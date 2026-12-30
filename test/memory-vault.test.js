import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import {
  MAX_INJECT_BYTES,
  MemoryStore,
  MemoryVaultError,
  queryTerms,
  registerMemoryVault,
  renderMemoryContext,
} from '../host/memory.js'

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
    logger: { warn() {} },
    systemPrompt,
    tools: toolsService,
    services: {},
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

test('deduplicates checkpoints and keeps them read-only', () => {
  const fixture = temporaryStore()
  try {
    fixture.store.saveMemory({
      title: 'Compaction preference',
      content: 'A memory about the editor.',
    })
    const checkpoint = fixture.store.saveCheckpoint({
      compactionId: 'compaction-1',
      sessionId: 'session-1',
      text: 'Older discussion about the editor and the project.',
      time: Date.now(),
    })
    const duplicate = fixture.store.saveCheckpoint({
      compactionId: 'compaction-1',
      sessionId: 'session-1',
      text: 'Older discussion about the editor and the project.',
      time: Date.now(),
    })
    assert.equal(checkpoint.inserted, true)
    assert.equal(duplicate.inserted, false)
    assert.equal(fixture.store.state().counts.checkpoints, 1)
    assert.equal(fixture.store.search(queryTerms('older discussion'), 5)[0].kind, 'checkpoint')
    assert.throws(
      () => fixture.store.saveMemory({ id: checkpoint.id, title: 'Change', content: 'Change' }),
      error => error instanceof MemoryVaultError && error.code === 'memory/read-only',
    )
  } finally {
    fixture.remove()
  }
})

test('refuses a newer schema and replaces an unreadable file only on clear', () => {
  const fixture = temporaryStore()
  try {
    const db = new DatabaseSync(fixture.store.filePath)
    db.exec('PRAGMA user_version = 2')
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
    ctx.emit('session/event', session, {
      type: 'compaction/summary',
      data: { compactionId: 'off-1', summary: [{ type: 'text', text: 'Hidden discussion.' }] },
    })
    ctx.emit('session/event', session, { type: 'compaction/end', data: { compactionId: 'off-1' } })
    assert.equal(controller.state().counts.checkpoints, 0)

    config.features.memoryVault = true
    controller.refresh()
    ctx.emit('session/event', session, {
      type: 'compaction/summary',
      data: { compactionId: 'on-1', summary: [{ type: 'text', text: 'Saved discussion about the editor.' }] },
    })
    ctx.emit('session/event', session, { type: 'compaction/end', data: { compactionId: 'on-1' } })
    assert.equal(controller.state().counts.checkpoints, 1)
    ctx.emit('session/event', session, {
      type: 'compaction/summary',
      data: { compactionId: 'failed-1', summary: [{ type: 'text', text: 'Failed discussion.' }] },
    })
    ctx.emit('session/event', session, { type: 'compaction/end', data: { compactionId: 'failed-1', error: 'failed' } })
    assert.equal(controller.state().counts.checkpoints, 1)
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
