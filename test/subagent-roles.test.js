import assert from 'node:assert/strict'
import test from 'node:test'
import { RolesError, readRoles, registerRoleTool, saveRoles } from '../host/roles.js'

function role(overrides = {}) {
  return {
    id: 'reviewer',
    name: 'Reviewer',
    description: 'Reviews changes before they land.',
    instructions: 'Inspect the change for correctness, security, and missing tests. Report findings with file and line references.',
    enabled: true,
    agentPreset: 'standard',
    provider: 'provider',
    model: 'model',
    denyTools: [],
    ...overrides,
  }
}

function savingContext() {
  let saved
  const ctx = {
    fiber: { entry: { id: 'dsh-plus' } },
    get(name) {
      if (name === 'agentPresets') return { resolve: async id => ({ id }) }
      if (name === 'llm') {
        return {
          isModelInCatalog: async () => true,
          resolveCallConfig: async () => ({}),
        }
      }
      if (name === 'configEditor') {
        return {
          edit: async (entry, update) => { saved = update({}) },
        }
      }
      return undefined
    },
  }
  return { ctx, saved: () => saved }
}

function roleContext(config) {
  const handlers = new Map()
  const identities = new Map()
  const scope = {
    logger: { warn() {} },
    tools: {
      register() {
        return () => {}
      },
    },
    get(name) {
      if (name === 'sessionProjections') {
        return {
          getProjections(session) {
            return { values: { subagent: identities.get(session) } }
          },
        }
      }
      if (name === 'agents') return { list: () => [] }
      return undefined
    },
    on(name, callback) {
      const set = handlers.get(name) ?? new Set()
      set.add(callback)
      handlers.set(name, set)
      return () => { set.delete(callback) }
    },
    effect(callback) {
      callback()
    },
  }
  registerRoleTool({
    inject(services, callback) {
      callback(scope)
    },
  }, config)
  return {
    emit(name, payload) {
      for (const callback of handlers.get(name) ?? []) callback(payload)
    },
    addIdentity(session, label) {
      identities.set(session, { mode: 'continuable', label })
    },
  }
}

function fakeAgent(id, origin, context) {
  return {
    id,
    session: { header: { origin } },
    ctx: {
      get(name) {
        if (name === 'systemPrompt') return context
        if (name === 'tools') return { restrict: () => () => {} }
        return undefined
      },
    },
  }
}

test('readRoles keeps instructions and defaults a missing field to empty', () => {
  const roles = readRoles({
    roles: [
      role(),
      role({ id: 'explorer', name: 'Explorer', instructions: undefined }),
    ],
  })
  assert.equal(roles[0].instructions, role().instructions)
  assert.equal(roles[1].instructions, '')
})

test('saveRoles trims instructions and enforces the length limit', async () => {
  const { ctx, saved } = savingContext()
  const result = await saveRoles(ctx, {}, {
    roles: [role({ instructions: '  Inspect the diff.  ' })],
  })
  assert.equal(result.roles[0].instructions, 'Inspect the diff.')
  assert.equal(saved().roles[0].instructions, 'Inspect the diff.')

  await assert.rejects(
    saveRoles(ctx, {}, { roles: [role({ instructions: 'x'.repeat(8001) })] }),
    error => error instanceof RolesError
      && error.code === 'roles/invalid'
      && error.message === 'Role instructions may be at most 8000 characters.',
  )
  await assert.rejects(
    saveRoles(ctx, {}, { roles: [role({ instructions: 123 })] }),
    error => error instanceof RolesError
      && error.code === 'roles/invalid'
      && error.message === 'Role instructions must be a string.',
  )
})

test('registerRoleTool injects a role child instructions only once and releases them on disposal', () => {
  const contexts = []
  const prompt = {
    getContextOrder(name) {
      assert.equal(name, 'SUBAGENT_DELEGATION')
      return 120
    },
    context(definition) {
      contexts.push(definition)
      return () => {
        const index = contexts.indexOf(definition)
        if (index >= 0) contexts.splice(index, 1)
      }
    },
  }
  const config = {
    roles: [
      role(),
      role({ id: 'explorer', name: 'Explorer', instructions: '' }),
    ],
  }
  const runtime = roleContext(config)
  const child = fakeAgent('child-1', 'subagent', prompt)
  runtime.addIdentity(child.session, 'Reviewer (dsh-plus role:reviewer)')
  const plainChild = fakeAgent('child-2', 'subagent', prompt)
  runtime.addIdentity(plainChild.session, 'Helper')
  const emptyRoleChild = fakeAgent('child-3', 'subagent', prompt)
  runtime.addIdentity(emptyRoleChild.session, 'Explorer (dsh-plus role:explorer)')
  const parent = fakeAgent('parent-1', 'user', prompt)

  runtime.emit('agent/created', { agent: parent })
  runtime.emit('agent/created', { agent: plainChild })
  runtime.emit('agent/created', { agent: emptyRoleChild })
  assert.equal(contexts.length, 0)

  runtime.emit('agent/created', { agent: child })
  runtime.emit('agent/created', { agent: child })
  assert.equal(contexts.length, 1)
  assert.equal(contexts[0].name, 'dsh-plus:role-instructions')
  assert.equal(contexts[0].order, 122)
  assert.equal(contexts[0].interpolate, false)
  assert.equal(contexts[0].required, true)
  assert.equal(contexts[0].text, [
    'You are running as the subagent role "Reviewer".',
    'Follow these role instructions from the owner:',
    '',
    role().instructions,
  ].join('\n'))

  runtime.emit('agent/disposed', { agent: child })
  assert.equal(contexts.length, 0)

  config.roles[0].instructions = 'Updated instructions for the resumed child.'
  const resumed = fakeAgent('child-1', 'subagent', prompt)
  runtime.addIdentity(resumed.session, 'Reviewer (dsh-plus role:reviewer)')
  runtime.emit('agent/created', { agent: resumed })
  assert.equal(contexts.length, 1)
  assert.equal(contexts[0].text, [
    'You are running as the subagent role "Reviewer".',
    'Follow these role instructions from the owner:',
    '',
    'Updated instructions for the resumed child.',
  ].join('\n'))
})
