import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildTranscript,
  readRenamePreference,
  registerAutoRename,
  RenameError,
  renameSessionWithAi,
  saveFirstPrompt,
  saveRenamePreference,
} from '../host/rename.js'

function message(role, text, kind = 'user') {
  return {
    type: role === 'assistant' ? 'assistant/message' : 'user/message',
    data: role === 'assistant'
      ? { message: { content: [{ type: 'text', text }] } }
      : { source: { kind }, content: [{ type: 'text', text }] },
  }
}

test('buildTranscript keeps human and assistant text and skips injected user context', () => {
  const transcript = buildTranscript([
    message('user', 'Rename this session please'),
    message('user', 'injected context', 'plugin'),
    message('assistant', 'Here is the answer'),
  ])
  assert.equal(transcript, 'User: Rename this session please\n\nAssistant: Here is the answer')
})

test('buildTranscript keeps the first message and the newest tail when the input is too large', () => {
  const events = [message('user', 'First topic')]
  for (let index = 0; index < 20; index += 1) events.push(message('assistant', `reply ${index} ${'x'.repeat(40)}`))
  const transcript = buildTranscript(events, 300)
  assert.ok(Buffer.byteLength(transcript, 'utf8') <= 300)
  assert.match(transcript, /^User: First topic/)
  assert.match(transcript, /\[\.\.\. earlier messages omitted \.\.\.\]/)
  assert.match(transcript, /reply 19/)
})

test('buildTranscript rejects a session with no usable text', () => {
  assert.throws(() => buildTranscript([message('user', 'only injected', 'plugin')]), RenameError)
})

test('readRenamePreference reads volatile config and ignores malformed fields', () => {
  const preference = readRenamePreference({
    aiRename: { get: () => ({ provider: 'p', model: 'm', reasoningEffort: 7 }) },
  })
  assert.deepEqual(preference, { provider: 'p', model: 'm', reasoningEffort: '', firstPrompt: false })
  assert.deepEqual(readRenamePreference(undefined), { provider: '', model: '', reasoningEffort: '', firstPrompt: false })
})

test('renameSessionWithAi sends the transcript to the chosen model and applies its title', async () => {
  let request
  let renamed
  const services = {
    llm: {
      async prepareCall(config) {
        assert.deepEqual(config, { provider: 'p', model: 'm', maxTokens: 4096, reasoningEffort: 'low' })
        return {
          config,
          async *stream(options) {
            request = options
            yield { type: 'text-delta', index: 0, text: '"Fix the login bug."' }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
      },
    },
    sessionQuery: {
      async readSession() {
        return { events: [] }
      },
      async readSurface() {
        return { events: [message('user', 'The login page fails'), message('assistant', 'I fixed it')] }
      },
    },
    sessionController: {
      async rename(value) {
        renamed = value
        return { title: value.title, seq: 5 }
      },
    },
  }
  const ctx = { get: name => services[name] }
  const result = await renameSessionWithAi(
    ctx,
    { aiRename: { provider: 'p', model: 'm', reasoningEffort: 'low' } },
    'session-1',
  )
  assert.deepEqual(result, { title: 'Fix the login bug', seq: 5 })
  assert.deepEqual(renamed, { sessionId: 'session-1', title: 'Fix the login bug' })
  assert.equal(request.messages[0].content[0].text, 'Conversation excerpt:\n\nUser: The login page fails\n\nAssistant: I fixed it')
  assert.match(request.system, /reply with only the title/)
})

test('renameSessionWithAi falls back to the session primary model with its lowest effort', async () => {
  let route
  const services = {
    llm: {
      async resolveModelInfo(provider, model, signal) {
        assert.equal(provider, 'primary-provider')
        assert.equal(model, 'primary-model')
        assert.ok(signal instanceof AbortSignal)
        return { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }
      },
      async prepareCall(config) {
        route = config
        return {
          config,
          async *stream() {
            yield { type: 'text-delta', index: 0, text: 'Login fix' }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
      },
    },
    sessionQuery: {
      async readSession() {
        return {
          events: [{
            type: 'request/header',
            data: { header: { config: { provider: 'primary-provider', model: 'primary-model' } } },
          }],
        }
      },
      async readSurface() {
        return { events: [message('user', 'The login page fails')] }
      },
    },
    sessionController: {
      async rename(value) {
        return { title: value.title, seq: 9 }
      },
    },
  }
  const ctx = { get: name => services[name] }
  const result = await renameSessionWithAi(ctx, { aiRename: { provider: '', model: '', reasoningEffort: '' } }, 'session-2')
  assert.deepEqual(result, { title: 'Login fix', seq: 9 })
  assert.deepEqual(route, {
    provider: 'primary-provider',
    model: 'primary-model',
    maxTokens: 4096,
    reasoningEffort: 'low',
  })
})

test('registerAutoRename renames on the first human prompt only when enabled', async () => {
  let handler
  let renamed
  const services = {
    llm: {
      async prepareCall(config) {
        return {
          config,
          async *stream() {
            yield { type: 'text-delta', index: 0, text: 'Auto title' }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
      },
    },
    sessionQuery: {
      async readSession() {
        return {
          events: [{
            type: 'user/message',
            seq: 3,
            data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'first prompt' }] },
          }],
        }
      },
      async readSurface() {
        return { events: [message('user', 'first prompt')] }
      },
    },
    sessionController: {
      async rename(value) {
        renamed = value
        return { title: value.title, seq: 10 }
      },
    },
  }
  const ctx = {
    effect(fn) { fn() },
    on(name, fn) {
      if (name === 'session/event') handler = fn
      return () => {}
    },
    get(name) { return services[name] },
    logger: { warn() {} },
  }
  const session = { id: 'auto-1', header: { isSeeded: false } }
  const event = { type: 'user/message', seq: 3, data: { source: { kind: 'user' } } }
  registerAutoRename(ctx, { aiRename: { provider: 'p', model: 'm', reasoningEffort: '', firstPrompt: false } })
  handler(session, event)
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(renamed, undefined)

  registerAutoRename(ctx, { aiRename: { provider: 'p', model: 'm', reasoningEffort: '', firstPrompt: true } })
  handler(session, event)
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.deepEqual(renamed, { sessionId: 'auto-1', title: 'Auto title' })
})

test('registerAutoRename waits for the first request header when using the session model', async () => {
  let handler
  let renamed
  let hasHeader = false
  const services = {
    llm: {
      async resolveModelInfo() {
        return { reasoning: { efforts: [{ id: 'low' }] } }
      },
      async prepareCall(config) {
        return {
          config,
          async *stream() {
            yield { type: 'text-delta', index: 0, text: 'Deferred title' }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
      },
    },
    sessionQuery: {
      async readSession() {
        const events = [{
          type: 'user/message',
          seq: 3,
          data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'first prompt' }] },
        }]
        if (hasHeader) {
          events.push({
            type: 'request/header',
            seq: 5,
            data: { header: { config: { provider: 'primary-provider', model: 'primary-model' } } },
          })
        }
        return { events }
      },
      async readSurface() {
        return { events: [message('user', 'first prompt')] }
      },
    },
    sessionController: {
      async rename(value) {
        renamed = value
        return { title: value.title, seq: 10 }
      },
    },
  }
  const ctx = {
    effect(fn) { fn() },
    on(name, fn) {
      if (name === 'session/event') handler = fn
      return () => {}
    },
    get(name) { return services[name] },
    logger: { warn() {} },
  }
  const session = { id: 'auto-2', header: { isSeeded: false } }
  registerAutoRename(ctx, { aiRename: { provider: '', model: '', reasoningEffort: '', firstPrompt: true } })
  handler(session, { type: 'user/message', seq: 3, data: { source: { kind: 'user' } } })
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(renamed, undefined)

  hasHeader = true
  handler(session, { type: 'request/header', seq: 5 })
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.deepEqual(renamed, { sessionId: 'auto-2', title: 'Deferred title' })
})

test('the first-prompt toggle and the model preference save independently', async () => {
  let saved
  const ctx = {
    get(name) {
      if (name === 'configEditor') {
        return {
          async edit(entry, update) {
            saved = update({ aiRename: { provider: 'p', model: 'm', reasoningEffort: 'low', firstPrompt: true } })
          },
        }
      }
      return {
        async isModelInCatalog() { return true },
        async resolveCallConfig() {},
      }
    },
    fiber: { entry: {} },
  }
  const config = { aiRename: { provider: 'p', model: 'm', reasoningEffort: 'low', firstPrompt: true } }
  await saveFirstPrompt(ctx, config, { firstPrompt: false })
  assert.deepEqual(saved.aiRename, { provider: 'p', model: 'm', reasoningEffort: 'low', firstPrompt: false })
  await saveRenamePreference(ctx, config, { provider: 'q', model: 'n', reasoningEffort: '' })
  assert.deepEqual(saved.aiRename, { provider: 'q', model: 'n', reasoningEffort: '', firstPrompt: true })
})
