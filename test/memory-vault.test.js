import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import {
  MAX_INJECT_BYTES,
  MAX_COMPACTION_BYTES,
  MemoryStore,
  MemoryVaultError,
  combineInjectionTerms,
  queryTerms,
  registerMemoryVault,
  renderMemoryContext,
} from '../host/memory.js'
import { parseAutoNotes } from '../host/memory-auto.js'
import { memorySettingsEditor, readMemorySettings, saveMemorySettings } from '../host/memory-settings.js'

function temporaryStore(options = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), 'dsh-plus-memory-'))
  return {
    directory,
    store: new MemoryStore({
      filePath: path.join(directory, 'memory-vault.sqlite3'),
      displayPath: 'test',
      ...options,
    }),
    remove() {
      this.store.close()
      rmSync(directory, { recursive: true, force: true })
    },
  }
}

function createContext() {
  const handlers = new Map()
  const disposers = []
  const tools = new Map()
  const contextDefinitions = []
  const systemPrompt = {
    section() {
      return () => {}
    },
    context(definition) {
      contextDefinitions.push(definition)
      return () => {
        const index = contextDefinitions.indexOf(definition)
        if (index >= 0) contextDefinitions.splice(index, 1)
      }
    },
  }
  const toolsService = {
    register(definition) {
      tools.set(definition.name, definition)
      return () => {
        if (tools.get(definition.name) === definition) tools.delete(definition.name)
      }
    },
  }
  const context = {
    warnings: [],
    logger: { warn(...args) { context.warnings.push(args.map(String)) } },
    systemPrompt,
    tools: toolsService,
    services: {},
    get(name) {
      return context.services[name]
    },
    on(name, callback) {
      const set = handlers.get(name) ?? new Set()
      set.add(callback)
      handlers.set(name, set)
      return () => { set.delete(callback) }
    },
    effect(callback) {
      const dispose = callback()
      disposers.push(dispose)
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
    emit(name, ...args) {
      for (const callback of handlers.get(name) ?? []) callback(...args)
    },
    cleanup() {
      for (const dispose of disposers) if (typeof dispose === 'function') dispose()
    },
    contextDefinitions,
    tools,
  }
  const scope = {
    systemPrompt,
    tools: toolsService,
    get(name) {
      return context.services[name]
    },
    on(name, callback, options) {
      return context.on(name, callback, options)
    },
    effect(callback) {
      const dispose = callback()
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
  }
  context.inject = (services, callback) => {
    callback(scope)
  }
  return context
}

function createSession(id = 'session-1') {
  const events = []
  return {
    id,
    header: { origin: 'user' },
    events,
    surface: { nodes: [], replaceGeneration: 0, contentGeneration: 0 },
    eventAt(seq) {
      return events[seq]
    },
    addUser(id, text) {
      const seq = events.length
      events.push({
        type: 'user/message',
        data: {
          id,
          source: { kind: 'user' },
          content: [{ type: 'text', text }],
        },
      })
      this.surface.nodes.push(seq)
    },
  }
}

test('stores, searches, updates, and clears memories', () => {
  const fixture = temporaryStore()
  try {
    const saved = fixture.store.saveMemory({
      title: 'Preferred editor',
      content: 'The user prefers Helix for small edits.',
      tags: ['preferences'],
      pinned: true,
    })
    fixture.store.saveMemory({
      title: 'Project package manager',
      content: 'This repository uses pnpm for dependency installs.',
    })
    assert.equal(fixture.store.state().counts.memories, 2)
    assert.equal(fixture.store.search(queryTerms('what editor do I prefer'), 5)[0].id, saved.id)
    const updated = fixture.store.saveMemory({
      id: saved.id,
      title: 'Preferred editor',
      content: 'The user prefers Helix for all edits.',
    })
    assert.equal(updated.pinned, true)
    const read = fixture.store.read([saved.id, 'missing'])
    assert.equal(read.entries[0].content, 'The user prefers Helix for all edits.')
    assert.deepEqual(read.entries[0].tags, ['preferences'])
    assert.deepEqual(Object.keys(read.entries[0]).sort(), [
      'content', 'id', 'kind', 'pinned', 'tags', 'title', 'updatedAt',
    ])
    assert.deepEqual(read.missing, ['missing'])
    const context = renderMemoryContext(fixture.store.selectForInjection(queryTerms('which editor')))
    assert.match(context, /Helix/)
    assert.equal(fixture.store.clear().counts.memories, 0)
  } finally {
    fixture.remove()
  }
})

test('reads, updates, and deletes memories with conflict detection', () => {
  const fixture = temporaryStore()
  try {
    const memory = fixture.store.saveMemory({
      title: 'Editor',
      content: 'The user prefers Helix.',
      tags: ['preferences'],
      pinned: true,
    })
    const loaded = fixture.store.getEntry(memory.id)
    assert.equal(loaded.content, 'The user prefers Helix.')
    fixture.store.updateEntry({
      id: memory.id,
      title: 'Preferred editor',
      content: 'The user prefers Helix for all edits.',
      tags: ['preferences', 'tools'],
      pinned: false,
      expectedUpdatedAt: loaded.updatedAt,
    })
    const updated = fixture.store.getEntry(memory.id)
    assert.equal(updated.title, 'Preferred editor')
    assert.equal(updated.content, 'The user prefers Helix for all edits.')
    assert.deepEqual(updated.tags, ['preferences', 'tools'])
    assert.equal(updated.pinned, false)
    assert.throws(
      () => fixture.store.updateEntry({
        id: memory.id,
        title: 'Stale',
        content: 'Stale',
        expectedUpdatedAt: loaded.updatedAt,
      }),
      error => error instanceof MemoryVaultError && error.code === 'memory/changed',
    )
    assert.deepEqual(fixture.store.deleteEntry(memory.id), { id: memory.id })
    assert.equal(fixture.store.state().counts.memories, 0)
    assert.throws(
      () => fixture.store.deleteEntry(memory.id),
      error => error instanceof MemoryVaultError && error.code === 'memory/not-found',
    )
  } finally {
    fixture.remove()
  }
})

test('deleting a memory shrinks the database file', () => {
  const fixture = temporaryStore()
  try {
    const kept = fixture.store.saveMemory({ title: 'Keep', content: 'Kept.' })
    const removed = fixture.store.saveMemory({ title: 'Remove', content: 'x'.repeat(15000) })
    const before = fixture.store.state().usage.mainBytes
    assert.deepEqual(fixture.store.deleteEntry(removed.id), { id: removed.id })
    const state = fixture.store.state()
    assert.equal(state.counts.memories, 1)
    assert.ok(state.usage.mainBytes < before, `${state.usage.mainBytes} < ${before}`)
    assert.equal(fixture.store.getEntry(kept.id).content, 'Kept.')
    assert.equal(fixture.store.search(queryTerms('Remove'), 5).length, 0)
  } finally {
    fixture.remove()
  }
})

test('clearing memories shrinks the database file', () => {
  const fixture = temporaryStore()
  const empty = temporaryStore()
  try {
    fixture.store.saveMemory({ title: 'Remove', content: 'x'.repeat(15000) })
    const before = fixture.store.state().usage.mainBytes
    empty.store.clear()
    const baseline = empty.store.state().usage.mainBytes
    const cleared = fixture.store.clear()
    assert.equal(cleared.counts.memories, 0)
    assert.ok(before > baseline, `${before} > ${baseline}`)
    assert.equal(cleared.usage.mainBytes, baseline)
    assert.equal(fixture.store.search(queryTerms('Remove'), 5).length, 0)
  } finally {
    fixture.remove()
    empty.remove()
  }
})

test('removes legacy checkpoints when opening a version 1 vault', () => {
  const fixture = temporaryStore()
  try {
    const saved = fixture.store.saveMemory({ title: 'Keep', content: 'Kept.' })
    fixture.store.close()
    const db = new DatabaseSync(fixture.store.filePath)
    db.prepare(`INSERT INTO memory_entries
      (id, title, content, tags, pinned, kind, source_session_id, source_key, created_at, updated_at)
      VALUES (?, ?, ?, ?, 0, 'checkpoint', ?, ?, ?, ?)`)
      .run('abcdefabcdef', 'Legacy checkpoint', 'Old summary.', '["compaction"]', 'session-1', 'compaction:old',
        '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')
    db.exec('PRAGMA user_version = 1')
    db.close()
    const reopened = new MemoryStore({ filePath: fixture.store.filePath, displayPath: 'test' })
    assert.equal(reopened.state().counts.memories, 1)
    assert.equal(reopened.getEntry(saved.id).content, 'Kept.')
    reopened.close()
    const check = new DatabaseSync(fixture.store.filePath)
    assert.equal(check.prepare("SELECT COUNT(*) AS count FROM memory_entries WHERE kind = 'checkpoint'").get().count, 0)
    assert.equal(check.prepare('PRAGMA user_version').get().user_version, 3)
    assert.equal(check.prepare('SELECT COUNT(*) AS count FROM memory_cursors').get().count, 0)
    check.close()
  } finally {
    fixture.remove()
  }
})

test('refuses a newer schema and replaces an unreadable file only on clear', () => {
  const fixture = temporaryStore()
  try {
    const db = new DatabaseSync(fixture.store.filePath)
    db.exec('PRAGMA user_version = 4')
    db.close()
    assert.equal(fixture.store.state().error.code, 'memory/schema-newer')
    assert.throws(() => fixture.store.clear(), error => error.code === 'memory/schema-newer')
    fixture.remove()
    const directory = mkdtempSync(path.join(tmpdir(), 'dsh-plus-memory-'))
    try {
      const target = path.join(directory, 'target.sqlite3')
      const link = path.join(directory, 'link.sqlite3')
      new DatabaseSync(target).close()
      symlinkSync(target, link)
      const linked = new MemoryStore({ filePath: link, displayPath: 'test' })
      assert.equal(linked.state().error.code, 'memory/symlink')
      linked.clear()
      assert.equal(linked.state().counts.memories, 0)
      linked.close()
      const realDirectory = path.join(directory, 'real')
      mkdirSync(realDirectory)
      const targetDatabase = path.join(realDirectory, 'memory-vault.sqlite3')
      new DatabaseSync(targetDatabase).close()
      const directoryLink = path.join(directory, 'linked-dsh-plus')
      symlinkSync(realDirectory, directoryLink)
      const throughDirectory = new MemoryStore({
        filePath: path.join(directoryLink, 'memory-vault.sqlite3'),
        displayPath: 'test',
      })
      assert.throws(() => throughDirectory.clear(), error => error.code === 'memory/symlink-directory')
      assert.equal(existsSync(targetDatabase), true)
      throughDirectory.close()
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  } finally {
    fixture.remove()
  }
})

test('enforces the quota and keeps injected context within its budget', () => {
  const fixture = temporaryStore({ quotaBytes: 100 * 1024 })
  try {
    let failure
    for (let index = 0; index < 20; index += 1) {
      try {
        fixture.store.saveMemory({
          title: `Note ${index}`,
          content: 'x'.repeat(15000),
        })
      } catch (error) {
        failure = error
        break
      }
    }
    assert.equal(failure.code, 'memory/full')
    const rows = Array.from({ length: 10 }, (_, index) => ({
      id: String(index).padStart(12, 'a'),
      title: `Entry ${index}`,
      content: 'x'.repeat(5000),
      tags: [],
      pinned: index === 0,
    }))
    const context = renderMemoryContext(rows)
    assert.ok(Buffer.byteLength(context) <= MAX_INJECT_BYTES)
    assert.match(context, /Additional entries were omitted/)
    const newlineContext = renderMemoryContext([{
      id: 'aaaaaaaaaaaa',
      title: 'Newline heavy',
      content: 'a\n'.repeat(8000),
      tags: [],
      pinned: true,
    }])
    assert.ok(Buffer.byteLength(newlineContext) <= MAX_INJECT_BYTES)
  } finally {
    fixture.remove()
  }
})

test('injects the current claimed message on the first turn and stops when the feature is off', async () => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const config = { features: { memoryVault: true } }
  const controller = registerMemoryVault(ctx, config, {
    filePath: fixture.store.filePath,
    displayPath: 'test',
  })
  try {
    await ctx.tools.get('memory_save').execute({
      title: 'Preferred editor',
      content: 'The user prefers Helix for small edits.',
      pinned: true,
    })
    await ctx.tools.get('memory_save').execute({
      title: 'Project package manager',
      content: 'This repository uses pnpm for dependency installs.',
    })
    const session = createSession()
    ctx.emit('agent/inbox/claimed', {
      agent: { session },
      message: {
        id: 'message-1',
        source: { kind: 'user' },
        content: [{ type: 'text', text: 'Which package manager does this repository use?' }],
      },
    })
    assert.equal(ctx.contextDefinitions.length, 1)
    const firstTurn = ctx.contextDefinitions[0].text({ session })
    assert.match(firstTurn, /pnpm/)
    assert.match(firstTurn, /pinned/)
    assert.equal(ctx.tools.get('memory_save').host, 'independent')
    const child = createSession('session-child')
    ctx.emit('agent/inbox/claimed', {
      agent: { session: child },
      message: {
        id: 'child-message',
        source: { kind: 'agent-message' },
        content: [{ type: 'text', text: 'Which package manager does this repository use?' }],
      },
    })
    assert.match(ctx.contextDefinitions[0].text({ session: child }), /pnpm/)
    ctx.emit('session/event', session, { type: 'step/end', data: {} })
    assert.equal(ctx.contextDefinitions[0].text({ session }), '')
    session.addUser('message-1', 'Which package manager does this repository use?')
    assert.match(ctx.contextDefinitions[0].text({ session }), /pnpm/)

    config.features.memoryVault = false
    controller.refresh()
    assert.equal(ctx.contextDefinitions.length, 0)
    assert.equal(ctx.tools.size, 0)
    config.features.memoryVault = true
    controller.refresh()
    assert.equal(ctx.tools.size, 3)
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('hides memory tools and refuses execution in Minimal sessions', async () => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const denied = []
  const agentTools = {
    restrict({ deny }) {
      denied.push(...deny)
      return () => {}
    },
  }
  const agent = {
    id: 'agent-1',
    ctx: {
      get(name) {
        return name === 'tools' ? agentTools : undefined
      },
    },
    session: { id: 'minimal-session' },
  }
  ctx.services.agents = {
    list: () => [agent],
    get: () => agent,
  }
  ctx.services.agentPresets = {
    composedPreset: () => 'minimal',
    presetForSession: () => 'minimal',
  }
  const controller = registerMemoryVault(ctx, { features: { memoryVault: true } }, {
    filePath: fixture.store.filePath,
    displayPath: 'test',
  })
  try {
    assert.deepEqual([...new Set(denied)].sort(), ['memory_read', 'memory_save', 'memory_search'])
    await assert.rejects(
      ctx.tools.get('memory_search').execute({}, { agent }),
      /not available in Chat or Minimal sessions/,
    )
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('persists session cursors and upserts compaction summaries', () => {
  const fixture = temporaryStore()
  try {
    assert.equal(fixture.store.getCursor('session-1'), -1)
    fixture.store.setCursor('session-1', 42)
    fixture.store.setCursor('session-1', 57)
    assert.equal(fixture.store.getCursor('session-1'), 57)
    const first = fixture.store.saveAutoMemory({
      title: 'Compaction summary — session-1',
      content: 'First summary.',
      tags: ['compaction'],
      sourceSessionId: 'session-1',
      sourceKey: 'compaction:session-1',
      maxBytes: MAX_COMPACTION_BYTES,
    })
    assert.equal(first.created, true)
    const second = fixture.store.saveAutoMemory({
      title: 'Compaction summary — session-1',
      content: 'Second summary.',
      tags: ['compaction'],
      sourceSessionId: 'session-1',
      sourceKey: 'compaction:session-1',
      maxBytes: MAX_COMPACTION_BYTES,
    })
    assert.equal(second.created, false)
    assert.equal(second.id, first.id)
    assert.equal(fixture.store.state().counts.memories, 1)
    const summary = fixture.store.state().memories[0]
    assert.equal(summary.source, 'compaction')
    assert.equal(summary.sourceSessionId, 'session-1')
    const large = fixture.store.saveAutoMemory({
      title: 'Large compaction',
      content: 'x'.repeat(100 * 1024),
      sourceSessionId: 'session-2',
      sourceKey: 'compaction:session-2',
      maxBytes: MAX_COMPACTION_BYTES,
    })
    assert.equal(fixture.store.getEntry(large.id).content.length, 100 * 1024)
    fixture.store.clear()
    assert.equal(fixture.store.state().counts.memories, 0)
    assert.equal(fixture.store.getCursor('session-1'), 57)
  } finally {
    fixture.remove()
  }
})

test('auto-saves compaction summaries and respects the compaction toggle', () => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const config = { features: { memoryVault: true }, memory: { autoSaveCompaction: true } }
  const controller = registerMemoryVault(ctx, config, {
    filePath: fixture.store.filePath,
    displayPath: 'test',
  })
  try {
    const session = createSession('session-compact')
    ctx.emit('session/event', session, {
      type: 'compaction/summary',
      data: { summary: [{ type: 'text', text: 'Summary one.' }] },
    })
    assert.equal(controller.state().counts.memories, 1)
    assert.equal(controller.state().memories[0].excerpt, 'Summary one.')
    assert.equal(controller.state().memories[0].source, 'compaction')
    const firstId = controller.state().memories[0].id
    const firstEntry = controller.getEntry(firstId)
    controller.updateEntry({
      id: firstId,
      title: firstEntry.title,
      content: firstEntry.content,
      tags: ['mine'],
      pinned: true,
      expectedUpdatedAt: firstEntry.updatedAt,
    })
    ctx.emit('session/event', session, {
      type: 'compaction/summary',
      data: { summary: [{ type: 'text', text: 'Summary two.' }] },
    })
    assert.equal(controller.state().counts.memories, 1)
    assert.equal(controller.state().memories[0].id, firstId)
    assert.equal(controller.state().memories[0].excerpt, 'Summary two.')
    assert.equal(controller.state().memories[0].pinned, true)
    assert.deepEqual(controller.state().memories[0].tags, ['mine'])
    config.memory.autoSaveCompaction = false
    controller.refresh()
    ctx.emit('session/event', session, {
      type: 'compaction/summary',
      data: { summary: [{ type: 'text', text: 'Summary three.' }] },
    })
    assert.equal(controller.state().memories[0].excerpt, 'Summary two.')
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('uses the first human message for retrieval and can switch it off', async () => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const config = { features: { memoryVault: true }, memory: { autoReadFirstMessage: true } }
  const controller = registerMemoryVault(ctx, config, {
    filePath: fixture.store.filePath,
    displayPath: 'test',
  })
  try {
    await ctx.tools.get('memory_save').execute({
      title: 'Rust project',
      content: 'The user works on a Rust project that uses cargo.',
    })
    const session = createSession('session-first')
    session.addUser('first', 'I work on a Rust project')
    ctx.emit('session/event', session, session.events[0])
    session.addUser('later-1', 'hello')
    ctx.emit('session/event', session, session.events[1])
    session.addUser('later-2', 'ok')
    ctx.emit('session/event', session, session.events[2])
    session.addUser('later-3', 'status')
    ctx.emit('session/event', session, session.events[3])
    ctx.emit('agent/inbox/claimed', {
      agent: { session },
      message: {
        id: 'current',
        source: { kind: 'user' },
        content: [{ type: 'text', text: 'anything else' }],
      },
    })
    const context = ctx.contextDefinitions[0].text({ session })
    assert.match(context, /cargo/)
    config.memory.autoReadFirstMessage = false
    controller.refresh()
    assert.equal(ctx.contextDefinitions[0].text({ session }), '')
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('parses bounded automatic notes and combines first-message terms', () => {
  const notes = parseAutoNotes('```json\n{"notes":[{"id":"abcdefabcdef","title":"  Preferred editor  ","content":"Helix","tags":[" tools ","tools"],"pinned":true},{"title":"","content":"skip"}]}\n```')
  assert.deepEqual(notes, [{
    id: 'abcdefabcdef',
    title: 'Preferred editor',
    content: 'Helix',
    tags: ['tools'],
    pinned: true,
  }])
  assert.deepEqual(parseAutoNotes('{"notes":[{"title":"Plain","content":"Text"}]}'), [{
    title: 'Plain',
    content: 'Text',
  }])
  assert.deepEqual(parseAutoNotes('{"notes":[]}'), [])
  assert.deepEqual(parseAutoNotes('Here you go:\n{"notes":[]}\n\n[Note: nothing new]'), [])
  const terms = combineInjectionTerms('alpha beta gamma delta epsilon zeta eta', 'rust cargo project')
  assert.ok(terms.includes('rust'))
  assert.ok(terms.length <= 8)
})

test('idle auto-save summarizes only new events and advances the persisted bookmark', async t => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const reads = []
  const replies = [
    '{"notes":[{"title":"Editor","content":"The user prefers Helix."}]}',
    '{"notes":[]}',
  ]
  ctx.services.llm = {
    async prepareCall() {
      return {
        config: {},
        async *stream() {
          yield { type: 'text-delta', text: replies.shift() ?? '{"notes":[]}' }
          yield { type: 'finish', reason: { kind: 'completed' } }
        },
      }
    },
  }
  const events = [
    { type: 'turn/start', data: { turn: 1 } },
    {
      type: 'user/message',
      data: { id: 'u1', source: { kind: 'user' }, content: [{ type: 'text', text: 'I prefer Helix.' }] },
    },
    {
      type: 'assistant/message',
      data: { message: { content: [{ type: 'text', text: 'Noted.' }] } },
    },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
  ]
  const session = {
    id: 'session-idle',
    header: { origin: 'user' },
    inheritedEventCount: 0,
    surface: { nodes: [] },
    events,
    get seq() { return this.events.length },
    async readEvents(from, to) {
      reads.push([from, to])
      return this.events.slice(from, to)
    },
    eventAt(seq) { return this.events[seq] },
  }
  const config = {
    features: { memoryVault: true },
    memory: { autoSaveIdle: true, autoReadFirstMessage: false, idleMinutes: 1, provider: 'p', model: 'm' },
  }
  const controller = registerMemoryVault(ctx, config, {
    filePath: fixture.store.filePath,
    displayPath: 'test',
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    ctx.emit('session/event', session, events[3])
    controller.refresh()
    t.mock.timers.tick(60_000)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(ctx.warnings.length, 0, JSON.stringify(ctx.warnings))
    assert.equal(controller.state().counts.memories, 1)
    assert.equal(controller.state().memories[0].source, 'idle')
    assert.equal(controller.state().memories[0].sourceSessionId, 'session-idle')
    assert.equal(controller.state().memories[0].excerpt, 'The user prefers Helix.')
    assert.deepEqual(reads[0], [0, 4])
    session.events.push(
      { type: 'turn/start', data: { turn: 2 } },
      {
        type: 'user/message',
        data: { id: 'u2', source: { kind: 'user' }, content: [{ type: 'text', text: 'Anything new?' }] },
      },
      {
        type: 'assistant/message',
        data: { message: { content: [{ type: 'text', text: 'Nothing new.' }] } },
      },
      { type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } },
    )
    ctx.emit('session/event', session, session.events[7])
    t.mock.timers.tick(60_000)
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(reads[1], [4, 8])
    assert.equal(controller.state().counts.memories, 1)
    const readsBeforeDispose = reads.length
    session.events.push(
      { type: 'turn/start', data: { turn: 3 } },
      {
        type: 'user/message',
        data: { id: 'u3', source: { kind: 'user' }, content: [{ type: 'text', text: 'One more?' }] },
      },
      {
        type: 'assistant/message',
        data: { message: { content: [{ type: 'text', text: 'Sure.' }] } },
      },
      { type: 'turn/end', data: { turn: 3, reason: { kind: 'completed' } } },
    )
    ctx.emit('session/event', session, session.events[11])
    ctx.emit('session/disposed', session)
    t.mock.timers.tick(60_000)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(reads.length, readsBeforeDispose)
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('memory settings default on and validate route changes', async () => {
  const ctx = createContext()
  ctx.services.llm = {
    async isModelInCatalog() { return true },
    async resolveCallConfig() {},
    listProviders: async () => [{ id: 'p', name: 'P' }],
    listModels: async () => [{ id: 'm', name: 'M' }],
    async resolveModelInfo() {
      return { reasoning: { efforts: [{ id: 'low', name: 'Low' }], defaultEffort: null } }
    },
  }
  ctx.services.configEditor = {
    async edit(entry, update) {
      const next = update(entry.config)
      entry.config = next
      return next
    },
  }
  ctx.fiber = { entry: { config: {} } }
  const config = { features: { memoryVault: true } }
  assert.deepEqual(readMemorySettings(config), {
    autoSaveIdle: true,
    autoSaveCompaction: true,
    autoReadFirstMessage: true,
    idleMinutes: 5,
    provider: '',
    model: '',
    reasoningEffort: '',
  })
  await assert.rejects(saveMemorySettings(ctx, config, { model: 'm' }), /provider and model/)
  await assert.rejects(saveMemorySettings(ctx, config, { reasoningEffort: 'low' }), /provider and model/)
  await assert.rejects(saveMemorySettings(ctx, config, { idleMinutes: 0 }), /idleMinutes/)
  const saved = await saveMemorySettings(ctx, config, {
    autoSaveIdle: false,
    idleMinutes: 7,
    provider: 'p',
    model: 'm',
    reasoningEffort: 'low',
  })
  assert.equal(saved.settings.autoSaveIdle, false)
  assert.equal(saved.settings.idleMinutes, 7)
  const current = ctx.fiber.entry.config
  assert.equal(readMemorySettings(current).provider, 'p')
  const cleared = await saveMemorySettings(ctx, current, { provider: '' })
  assert.equal(cleared.settings.model, '')
  assert.equal(cleared.settings.reasoningEffort, '')
  const editor = await memorySettingsEditor(ctx, ctx.fiber.entry.config, new URLSearchParams())
  assert.equal(editor.settings.idleMinutes, 7)
  assert.deepEqual(editor.providers, [{ id: 'p', name: 'P' }])
  const efforts = await memorySettingsEditor(ctx, ctx.fiber.entry.config, new URLSearchParams('provider=p&model=m'))
  assert.deepEqual(efforts.efforts, [{ id: 'low', name: 'Low' }])
})

test('loads the first human message from the log and keeps it after compaction', async () => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const config = { features: { memoryVault: true }, memory: { autoReadFirstMessage: true } }
  registerMemoryVault(ctx, config, { filePath: fixture.store.filePath, displayPath: 'test' })
  try {
    await ctx.tools.get('memory_save').execute({
      title: 'Rust project',
      content: 'The user works on a Rust project that uses cargo.',
    })
    const events = [{ type: 'turn/start', data: { turn: 1 } }]
    const session = {
      id: 'session-log-first',
      header: { origin: 'user' },
      surface: { nodes: [] },
      get seq() { return events.length },
      async readEvents(from, to) { return events.slice(from, to) },
      eventAt(seq) { return events[seq] },
      addUser(id, text) {
        const seq = events.length
        events.push({
          type: 'user/message',
          data: { id, source: { kind: 'user' }, content: [{ type: 'text', text }] },
        })
        this.surface.nodes.push(seq)
        return seq
      },
    }
    ctx.emit('session/event', session, events[0])
    await new Promise(resolve => setImmediate(resolve))
    session.addUser('first', 'I work on a Rust project')
    ctx.emit('session/event', session, events[1])
    await new Promise(resolve => setImmediate(resolve))
    for (const text of ['hello', 'ok', 'status', 'anything']) {
      const seq = session.addUser(`later-${text}`, text)
      ctx.emit('session/event', session, events[seq])
    }
    session.surface.nodes = [events.length - 1]
    ctx.emit('agent/inbox/claimed', {
      agent: { session },
      message: {
        id: 'current',
        source: { kind: 'user' },
        content: [{ type: 'text', text: 'anything else' }],
      },
    })
    assert.match(ctx.contextDefinitions[0].text({ session }), /cargo/)
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('idle auto-save shows full note content and preserves tags and pinned on update', async t => {
  const fixture = temporaryStore()
  const ctx = createContext()
  const longContent = `The user prefers Helix. ${'x'.repeat(300)} END`
  const existing = fixture.store.saveMemory({
    title: 'Editor',
    content: longContent,
    tags: ['tools'],
    pinned: true,
  })
  let prompt = ''
  ctx.services.llm = {
    async prepareCall() {
      return {
        config: {},
        async *stream(options) {
          prompt = options.messages[0].content[0].text
          yield {
            type: 'text-delta',
            text: JSON.stringify({
              notes: [{ id: existing.id, title: 'Editor', content: 'Updated preference.' }],
            }),
          }
          yield { type: 'finish', reason: { kind: 'completed' } }
        },
      }
    },
  }
  const events = [
    { type: 'turn/start', data: { turn: 1 } },
    {
      type: 'user/message',
      data: { id: 'u1', source: { kind: 'user' }, content: [{ type: 'text', text: 'I switched to Helix.' }] },
    },
    {
      type: 'assistant/message',
      data: { message: { content: [{ type: 'text', text: 'Noted.' }] } },
    },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
  ]
  const session = {
    id: 'session-update',
    header: { origin: 'user' },
    inheritedEventCount: 0,
    surface: { nodes: [] },
    get seq() { return events.length },
    async readEvents(from, to) { return events.slice(from, to) },
    eventAt(seq) { return events[seq] },
  }
  const config = {
    features: { memoryVault: true },
    memory: { autoSaveIdle: true, autoReadFirstMessage: false, idleMinutes: 1, provider: 'p', model: 'm' },
  }
  const controller = registerMemoryVault(ctx, config, {
    filePath: fixture.store.filePath,
    displayPath: 'test',
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    ctx.emit('session/event', session, events[3])
    t.mock.timers.tick(60_000)
    await new Promise(resolve => setImmediate(resolve))
    assert.match(prompt, /END/)
    const entry = controller.getEntry(existing.id)
    assert.equal(entry.content, 'Updated preference.')
    assert.deepEqual(entry.tags, ['tools'])
    assert.equal(entry.pinned, true)
    assert.equal(controller.state().counts.memories, 1)
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})

test('idle auto-save skips subagent and Chat/Minimal sessions', async t => {
  const fixture = temporaryStore()
  const ctx = createContext()
  let calls = 0
  ctx.services.llm = {
    async prepareCall() {
      calls += 1
      return {
        config: {},
        async *stream() {
          yield { type: 'finish', reason: { kind: 'completed' } }
        },
      }
    },
  }
  const sessionFor = id => ({
    id,
    header: { origin: 'user' },
    inheritedEventCount: 0,
    surface: { nodes: [] },
    seq: 4,
    async readEvents() { return [] },
    eventAt() { return undefined },
  })
  const subagent = sessionFor('subagent-session')
  subagent.header = { origin: 'subagent' }
  const chat = sessionFor('chat-session')
  ctx.services.agents = {
    get: id => (id === 'chat-session' ? { id, session: chat, ctx: {} } : undefined),
    list: () => [],
  }
  ctx.services.agentPresets = { composedPreset: () => 'chat' }
  const config = {
    features: { memoryVault: true },
    memory: { autoSaveIdle: true, idleMinutes: 1, provider: 'p', model: 'm' },
  }
  registerMemoryVault(ctx, config, { filePath: fixture.store.filePath, displayPath: 'test' })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    ctx.emit('session/event', subagent, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
    ctx.emit('session/event', chat, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
    t.mock.timers.tick(60_000)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(calls, 0)
  } finally {
    ctx.cleanup()
    fixture.remove()
  }
})
