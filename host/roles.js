import { featureEnabled } from './features.js'

const ROLE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const ROLE_NAME_MAX = 80
const ROLE_DESCRIPTION_MAX = 2000
const ROLE_INSTRUCTIONS_MAX = 8000
const ROLE_FIELD_MAX = 256
const MAX_ROLES = 50
const MAX_DENY_TOOLS = 100
const MAX_TOOL_NAME = 128
const DENIED_TOOLS_TEXT_MAX = 240
const ROLE_TOOL_NAME = 'subagent_role'
const ROLE_GUIDANCE_SECTION = 'dsh-plus:subagent-roles'
const CHILD_NAME = /^[a-z][a-z0-9-]{0,31}$/
const ROLE_LABEL_PATTERN = /\(dsh-plus role:([a-z0-9][a-z0-9-]{0,63})\)$/

/** Error with a stable code and owner-facing message. */
export class RolesError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'RolesError'
    this.code = code
    this.status = status
  }
}

function objectValue(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requiredText(value, field, max) {
  if (typeof value !== 'string') throw new RolesError('roles/invalid', `${field} must be a string.`)
  const text = value.trim()
  if (text.length === 0) throw new RolesError('roles/invalid', `${field} is required.`)
  if (text.length > max) throw new RolesError('roles/invalid', `${field} may be at most ${max} characters.`)
  return text
}

function optionalText(value, field, max) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new RolesError('roles/invalid', `${field} must be a string.`)
  const text = value.trim()
  if (text.length > max) throw new RolesError('roles/invalid', `${field} may be at most ${max} characters.`)
  return text
}

function slugOf(name) {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
  return slug.length === 0 ? 'role' : slug
}

function routeKey(provider, model, effort) {
  return `${provider}\u0000${model}\u0000${effort ?? ''}`
}

function configuredRoles(config) {
  const value = config?.roles
  if (Array.isArray(value)) return value
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    const current = value.get()
    return Array.isArray(current) ? current : []
  }
  return []
}

function denyToolNameProblem(name) {
  if (name.length === 0) return 'A denied tool name cannot be empty.'
  if (name.length > MAX_TOOL_NAME) return `A denied tool name may be at most ${MAX_TOOL_NAME} characters.`
  if (/[\s\u0000-\u001f\u007f]/.test(name)) return 'A denied tool name cannot contain whitespace or control characters.'
  if (name === 'run_code') return 'The run_code entry cannot be denied; deny the tools it would call instead.'
  return undefined
}

function denyToolsOf(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const names = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const name = entry.trim()
    if (denyToolNameProblem(name) !== undefined || seen.has(name)) continue
    seen.add(name)
    names.push(name)
    if (names.length >= MAX_DENY_TOOLS) break
  }
  return names
}

function validateDenyTools(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new RolesError('roles/invalid', 'denyTools must be an array of tool names.')
  }
  if (value.length > MAX_DENY_TOOLS) {
    throw new RolesError('roles/invalid', `At most ${MAX_DENY_TOOLS} denied tools are supported per role.`)
  }
  const denyTools = []
  const seen = new Set()
  for (const candidate of value) {
    if (typeof candidate !== 'string') {
      throw new RolesError('roles/invalid', 'Each denied tool must be a string.')
    }
    const toolName = candidate.trim()
    const problem = denyToolNameProblem(toolName)
    if (problem !== undefined) throw new RolesError('roles/invalid', problem)
    if (seen.has(toolName)) continue
    seen.add(toolName)
    denyTools.push(toolName)
  }
  return denyTools
}

function enabledRoles(config) {
  return readRoles(config).filter(role =>
    role.enabled && role.agentPreset.length > 0 && role.provider.length > 0 && role.model.length > 0)
}

/**
 * Read saved roles, keeping malformed entries visible for repair.
 * @param config - Saved plugin configuration.
 * @returns Role rows in saved order.
 */
export function readRoles(config) {
  const raw = configuredRoles(config)
  return raw.filter(objectValue).map((role, index) => ({
    id: typeof role.id === 'string' && role.id.length > 0 ? role.id : `role-${index + 1}`,
    name: typeof role.name === 'string' ? role.name : 'Unnamed role',
    description: typeof role.description === 'string' ? role.description : '',
    instructions: typeof role.instructions === 'string' ? role.instructions : '',
    enabled: role.enabled !== false,
    agentPreset: typeof role.agentPreset === 'string' ? role.agentPreset : '',
    provider: typeof role.provider === 'string' ? role.provider : '',
    model: typeof role.model === 'string' ? role.model : '',
    ...(typeof role.reasoningEffort === 'string' && role.reasoningEffort.length > 0
      ? { reasoningEffort: role.reasoningEffort }
      : {}),
    denyTools: denyToolsOf(role.denyTools),
  }))
}

async function validatePreset(agentPresets, id) {
  let preset
  try {
    preset = await agentPresets.resolve(id)
  } catch {
    throw new RolesError('roles/preset-invalid', `Unknown agent preset: ${id}`, 400)
  }
  if (preset.broken !== undefined) {
    throw new RolesError('roles/preset-invalid', `Agent preset ${id} is currently broken: ${preset.broken}`, 400)
  }
}

async function validateRoute(llm, provider, model, reasoningEffort, cache) {
  const key = routeKey(provider, model, reasoningEffort)
  if (cache.has(key)) return
  let inCatalog
  try {
    inCatalog = await llm.isModelInCatalog(provider, model)
  } catch (error) {
    throw new RolesError('roles/model-invalid', `The provider model catalog could not be read for ${provider}/${model}: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!inCatalog) {
    throw new RolesError('roles/model-invalid', `${provider}/${model} is not in the provider's live model catalog.`)
  }
  try {
    await llm.resolveCallConfig({
      provider,
      model,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
    })
  } catch (error) {
    throw new RolesError('roles/model-invalid', `The model route is not available: ${error instanceof Error ? error.message : String(error)}`)
  }
  cache.set(key, true)
}

async function validateRoles(ctx, rawRoles) {
  if (!Array.isArray(rawRoles)) throw new RolesError('roles/invalid', 'roles must be an array.')
  if (rawRoles.length > MAX_ROLES) throw new RolesError('roles/invalid', `At most ${MAX_ROLES} roles are supported.`)
  const llm = ctx.get('llm')
  const agentPresets = ctx.get('agentPresets')
  if (llm === undefined || agentPresets === undefined) {
    throw new RolesError('roles/unavailable', 'The model catalog or agent preset registry is unavailable.', 503)
  }
  const roles = []
  const names = new Set()
  const providedIds = new Set()
  for (const raw of rawRoles) {
    if (!objectValue(raw)) throw new RolesError('roles/invalid', 'Each role must be an object.')
    const name = requiredText(raw.name, 'Role name', ROLE_NAME_MAX)
    const folded = name.toLocaleLowerCase()
    if (names.has(folded)) throw new RolesError('roles/duplicate-name', `Role names must be unique; "${name}" appears more than once.`)
    names.add(folded)
    const description = optionalText(raw.description, 'Role description', ROLE_DESCRIPTION_MAX)
    const instructions = optionalText(raw.instructions, 'Role instructions', ROLE_INSTRUCTIONS_MAX)
    if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') {
      throw new RolesError('roles/invalid', 'enabled must be a boolean.')
    }
    const enabled = raw.enabled !== false
    const agentPreset = requiredText(raw.agentPreset, 'Agent preset', ROLE_FIELD_MAX)
    const provider = requiredText(raw.provider, 'Provider', ROLE_FIELD_MAX)
    const model = requiredText(raw.model, 'Model', ROLE_FIELD_MAX)
    let reasoningEffort
    if (raw.reasoningEffort !== undefined && raw.reasoningEffort !== null && raw.reasoningEffort !== '') {
      reasoningEffort = requiredText(raw.reasoningEffort, 'Reasoning effort', ROLE_FIELD_MAX)
    }
    const denyTools = validateDenyTools(raw.denyTools)
    let id
    if (raw.id !== undefined && raw.id !== null && raw.id !== '') {
      if (typeof raw.id !== 'string' || !ROLE_ID.test(raw.id)) {
        throw new RolesError('roles/invalid', 'Role ids must be lower-case letters, digits, and hyphens.')
      }
      if (providedIds.has(raw.id)) throw new RolesError('roles/duplicate-id', `Role id "${raw.id}" appears more than once.`)
      providedIds.add(raw.id)
      id = raw.id
    }
    roles.push({
      ...(id === undefined ? {} : { id }),
      name,
      description,
      instructions,
      enabled,
      agentPreset,
      provider,
      model,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
      denyTools,
    })
  }
  const usedIds = new Set(providedIds)
  for (const role of roles) {
    if (role.id !== undefined) continue
    const base = slugOf(role.name)
    let id = base
    let suffix = 2
    while (usedIds.has(id)) {
      id = `${base}-${suffix}`
      suffix += 1
    }
    usedIds.add(id)
    role.id = id
  }
  const presetCache = new Map()
  for (const role of roles) {
    if (presetCache.has(role.agentPreset)) continue
    await validatePreset(agentPresets, role.agentPreset)
    presetCache.set(role.agentPreset, true)
  }
  const routeCache = new Map()
  for (const role of roles) {
    await validateRoute(llm, role.provider, role.model, role.reasoningEffort, routeCache)
  }
  return roles
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * List the provider model catalog with per-provider failures.
 * @param ctx - Host context.
 * @returns Providers, models by provider id, and model load failures.
 */
export async function modelCatalog(ctx) {
  const llm = ctx.get('llm')
  if (llm === undefined) {
    throw new RolesError('roles/unavailable', 'The model catalog is unavailable.', 503)
  }
  const providers = await Promise.resolve(llm.listProviders())
  const models = {}
  const modelErrors = {}
  await Promise.all(providers.map(async provider => {
    try {
      models[provider.id] = (await llm.listModels(provider.id)).map(model => ({
        id: model.id,
        name: model.name,
        ...(model.description === undefined ? {} : { description: model.description }),
      }))
    } catch (error) {
      models[provider.id] = []
      modelErrors[provider.id] = errorMessage(error)
    }
  }))
  return {
    providers: providers.map(provider => ({ id: provider.id, name: provider.name })),
    models,
    modelErrors,
  }
}

async function modelOptions(ctx) {
  const agentPresets = ctx.get('agentPresets')
  if (agentPresets === undefined) {
    throw new RolesError('roles/unavailable', 'The model catalog or agent preset registry is unavailable.', 503)
  }
  const [presets, catalog] = await Promise.all([
    agentPresets.list(),
    modelCatalog(ctx),
  ])
  return {
    presets: presets.map(preset => ({
      id: preset.id,
      ...(preset.name === undefined ? {} : { name: preset.name }),
      ...(preset.description === undefined ? {} : { description: preset.description }),
      ...(preset.broken === undefined ? {} : { broken: preset.broken }),
    })),
    ...catalog,
  }
}

/**
 * List the tool names a preset's scope offers.
 * @param ctx - Host context.
 * @param id - Agent preset id.
 * @returns The preset id and its sorted tool names.
 */
async function presetTools(ctx, id) {
  const agentPresets = ctx.get('agentPresets')
  if (agentPresets === undefined) {
    throw new RolesError('roles/unavailable', 'The agent preset registry is unavailable.', 503)
  }
  await validatePreset(agentPresets, id)
  const tools = ctx.get('tools')
  if (tools === undefined) {
    throw new RolesError('roles/tools-unavailable', 'The tool registry is unavailable.', 503)
  }
  let lease
  try {
    lease = await agentPresets.acquireScope(id)
    const names = new Set()
    for (const tool of tools.getAll(lease.key)) {
      if (tool.name !== 'run_code') names.add(tool.name)
    }
    return { preset: id, tools: [...names].sort((left, right) => left.localeCompare(right)) }
  } catch (error) {
    throw new RolesError('roles/tools-unavailable', `The preset tool list could not be read: ${errorMessage(error)}`, 503)
  } finally {
    if (lease !== undefined) {
      try {
        await lease[Symbol.asyncDispose]()
      } catch {
        // Releasing the preset lease is best effort.
      }
    }
  }
}

/**
 * Serve the role editor or one model's valid efforts.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 * @param query - Request query parameters.
 * @returns Role rows and editor options, or model efforts.
 */
export async function roleEditor(ctx, config, query) {
  const preset = query.get('preset')
  const provider = query.get('provider')
  const model = query.get('model')
  if (preset !== null) {
    if (provider !== null || model !== null) {
      throw new RolesError('roles/invalid', 'Ask for a preset tool list or model efforts, not both.')
    }
    if (preset.length === 0 || preset.length > ROLE_FIELD_MAX) {
      throw new RolesError('roles/invalid', 'A preset id is required.')
    }
    return presetTools(ctx, preset)
  }
  if (provider !== null || model !== null) {
    if (provider === null || provider.length === 0 || model === null || model.length === 0) {
      throw new RolesError('roles/invalid', 'provider and model are both required.')
    }
    if (provider.length > ROLE_FIELD_MAX || model.length > ROLE_FIELD_MAX) {
      throw new RolesError('roles/invalid', 'provider and model are too long.')
    }
    const llm = ctx.get('llm')
    if (llm === undefined) throw new RolesError('roles/unavailable', 'The model catalog is unavailable.', 503)
    let info
    try {
      info = await llm.resolveModelInfo(provider, model)
    } catch (error) {
      throw new RolesError('roles/model-invalid', `The model route could not be read: ${errorMessage(error)}`)
    }
    return {
      provider,
      model,
      efforts: info.reasoning?.efforts ?? [],
      defaultEffort: info.reasoning?.defaultEffort ?? null,
    }
  }
  return { roles: readRoles(config), ...await modelOptions(ctx) }
}

/**
 * Validate and save the complete role list.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 * @param body - Request payload with a roles array.
 * @returns The normalized saved roles.
 */
export async function saveRoles(ctx, config, body) {
  if (!objectValue(body)) throw new RolesError('roles/invalid', 'A JSON object is required.')
  const roles = await validateRoles(ctx, body.roles)
  const editor = ctx.get('configEditor')
  const entry = ctx.fiber?.entry
  if (editor === undefined || entry === undefined) {
    throw new RolesError('roles/config-unavailable', 'This profile cannot save plugin configuration.', 503)
  }
  try {
    await editor.edit(entry, current => ({ ...current, roles }))
  } catch (error) {
    throw new RolesError('roles/save-failed', `The role configuration could not be saved: ${errorMessage(error)}`, 409)
  }
  return { roles }
}

function shortRoleDescription(role) {
  return role.description.length > 240 ? `${role.description.slice(0, 237)}...` : role.description
}

function roleToolDescription(roles) {
  const lines = roles.map(role => {
    const description = shortRoleDescription(role)
    const deniedText = role.denyTools.join(', ')
    const denied = role.denyTools.length === 0
      ? ''
      : ` (denied tools: ${deniedText.length > DENIED_TOOLS_TEXT_MAX ? `${deniedText.slice(0, DENIED_TOOLS_TEXT_MAX - 3)}...` : deniedText})`
    return `- ${role.id} — ${role.name}${description.length > 0 ? `: ${description}` : ''}${denied}`
  })
  return [
    'Use this instead of `subagent` for a fresh, self-contained delegation whenever one of the enabled roles below fits the task.',
    'If no enabled role fits, use `subagent`. Use `subagent_fork` when the child needs this conversation’s completed steps.',
    'The role fixes the child agent preset, LLM provider, model, and reasoning effort.',
    'The child also receives the role’s saved behavior instructions.',
    'This tool has no model, provider, or effort fields; choose only a role and the task.',
    'The child does not share this conversation, so include everything it needs.',
    'The tool returns immediately; the runtime delivers the child result when it finishes.',
    'Enabled roles:',
    ...lines,
  ].join('\n')
}

function roleGuidanceText(roles) {
  const lines = roles.map(role => {
    const description = shortRoleDescription(role)
    return `- ${role.id} — ${role.name}${description.length > 0 ? `: ${description}` : ''}`
  })
  return [
    `Prefer \`${ROLE_TOOL_NAME}\` over \`subagent\` for fresh, self-contained delegation whenever one of the enabled roles below fits the task. If no enabled role fits, use \`subagent\`. Use \`subagent_fork\` when the child needs this conversation’s completed steps.`,
    'Start independent delegations together in one assistant message and continue useful work while they run. When only waiting for their results remains, end your turn instead of sleeping or polling; the next result starts a new turn.',
    'Enabled roles:',
    ...lines,
  ].join('\n')
}

function roleLabel(role) {
  return `${role.name} (dsh-plus role:${role.id})`
}

function roleIdFromLabel(label) {
  if (typeof label !== 'string') return undefined
  const match = ROLE_LABEL_PATTERN.exec(label)
  return match === null ? undefined : match[1]
}

function roleInstructionsText(role) {
  return [
    `You are running as the subagent role "${role.name}".`,
    'Follow these role instructions from the owner:',
    '',
    role.instructions,
  ].join('\n')
}

export function currentPreset(scope, agent) {
  const registry = scope.get('agentPresets')
  if (registry === undefined) return undefined
  return registry.composedPreset(agent.ctx) ?? registry.presetForSession(agent.session) ?? undefined
}

/**
 * Register the role-aware tool and hide it from Chat and Minimal sessions.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 */
export function registerRoleTool(ctx, config) {
  let refresh = () => {}
  ctx.inject(['tools', 'subagents'], scope => {
    let disposeTool
    const publish = () => {
      if (disposeTool !== undefined) {
        disposeTool()
        disposeTool = undefined
      }
      if (!featureEnabled(config, 'subagentRoles')) return
      const roles = enabledRoles(config)
      if (roles.length === 0) return
      const choices = roles.map(role => role.id)
      const definition = {
        name: ROLE_TOOL_NAME,
        description: roleToolDescription(roles),
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            role: {
              type: 'string',
              enum: choices,
              description: 'Configured role id to run. The role fixes its preset, provider, model, and reasoning effort.',
            },
            task: {
              type: 'string',
              description: 'The complete, self-contained task for the role. The child does not share this conversation, so include everything it needs.',
            },
            name: {
              type: 'string',
              description: 'Optional short name for the subagent, unique among the subagents you create: lower-case letters, digits, and hyphens, starting with a letter, at most 32 characters; lead is reserved for the root agent.',
            },
          },
          required: ['role', 'task'],
        },
        output: {
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              kind: { type: 'string', const: 'activation' },
              name: { type: 'string' },
              role: { type: 'string' },
            },
            required: ['kind', 'name', 'role'],
          },
          render: (args, value) => [{ type: 'text', text: `started subagent ${value.name} as role ${value.role}` }],
          presentationMeta: (args, value) => ({ kind: value.kind, name: value.name, role: value.role }),
        },
        isConcurrencySafe: () => true,
        host: 'independent',
        guidance: {
          section: ROLE_GUIDANCE_SECTION,
          order: 'TOOL_SUBAGENT',
          retirement: 'The subagent role delegation tool is no longer available. Its instructions no longer apply.',
          text: roleGuidanceText(roles),
        },
        async execute(args, exec) {
          if (!featureEnabled(config, 'subagentRoles')) throw new Error('The subagent roles feature is disabled.')
          if (!objectValue(args)) throw new Error('subagent_role expects an object with role and task.')
          for (const key of Object.keys(args)) {
            if (key !== 'role' && key !== 'task' && key !== 'name') {
              throw new Error(`subagent_role does not accept "${key}". The role fixes the model and effort.`)
            }
          }
          if (typeof args.role !== 'string' || typeof args.task !== 'string') {
            throw new Error('subagent_role requires a role id and a task.')
          }
          const task = args.task.trim()
          if (task.length === 0) throw new Error('The subagent task is empty.')
          if (task.length > 262144) throw new Error('The subagent task is too long.')
          if (args.name !== undefined) {
            if (typeof args.name !== 'string' || !CHILD_NAME.test(args.name) || args.name === 'lead') {
              throw new Error('Subagent names must be lower-case letters, digits, and hyphens, starting with a letter, at most 32 characters; lead is reserved.')
            }
          }
          const role = enabledRoles(config).find(candidate => candidate.id === args.role)
          if (role === undefined) {
            throw new Error(`Unknown or disabled role: ${args.role}. Use a role id listed by subagent_role.`)
          }
          const parent = exec.agent
          if (parent === undefined) throw new Error('subagent_role requires a calling agent.')
          const preset = currentPreset(scope, parent)
          if (preset === 'chat' || preset === 'minimal') {
            throw new Error('subagent_role is not available in Chat or Minimal sessions.')
          }
          const spawn = scope.subagents.getProvider('spawn')
          if (spawn === undefined) throw new Error('The in-process spawn subagent backend is unavailable.')
          if (spawn.capabilities.agentPreset !== true || spawn.capabilities.agentOptions !== true) {
            throw new Error('The in-process spawn subagent backend cannot apply role presets and model options.')
          }
          const registry = scope.get('agentPresets')
          if (registry === undefined) throw new Error('The agent preset registry is unavailable.')
          try {
            const resolved = await registry.resolve(role.agentPreset)
            if (resolved.broken !== undefined) throw new Error(`Agent preset ${role.agentPreset} is broken: ${resolved.broken}`)
          } catch (error) {
            throw new Error(`The configured role preset is unavailable: ${errorMessage(error)}`)
          }
          const llm = scope.get('llm')
          if (llm === undefined) throw new Error('The LLM runtime is unavailable.')
          try {
            const found = await llm.isModelInCatalog(role.provider, role.model)
            if (!found) throw new Error(`${role.provider}/${role.model} is not in the provider's live model catalog.`)
            await llm.resolveCallConfig({
              provider: role.provider,
              model: role.model,
              ...(role.reasoningEffort === undefined ? {} : { reasoningEffort: role.reasoningEffort }),
            })
          } catch (error) {
            throw new Error(`The configured role model is unavailable: ${errorMessage(error)}`)
          }
          exec.signal.throwIfAborted()
          if (!featureEnabled(config, 'subagentRoles')) throw new Error('The subagent roles feature is disabled.')
          const maxDepth = scope.subagents.resolveMaxDepth()
          const started = await scope.subagents.startActivation({
            provider: 'spawn',
            label: roleLabel(role),
            ...(args.name === undefined ? {} : { name: args.name }),
            prompt: [{ type: 'text', text: task }],
            parent,
            agentPreset: role.agentPreset,
            agentOptions: {
              provider: role.provider,
              model: role.model,
              ...(role.reasoningEffort === undefined ? {} : { reasoningEffort: role.reasoningEffort }),
            },
            ...(maxDepth === undefined ? {} : { maxDepth }),
            signal: exec.signal,
            delivery: 'parent',
          })
          return { kind: 'activation', name: started.name, role: role.id }
        },
      }
      disposeTool = scope.effect(() => scope.tools.register(definition), 'dsh-plus: subagent_role tool')
    }
    refresh = publish

    const restrictions = new Map()
    const roleRestrictions = new Map()
    const roleInstructionRegistrations = new Map()
    const releaseRoleRegistration = (registrations, agentId) => {
      const disposal = registrations.get(agentId)
      if (disposal === undefined) return
      registrations.delete(agentId)
      try { disposal() } catch { /* the agent context already owns the registration */ }
    }
    const roleOfAgent = agent => {
      if (agent.session.header.origin !== 'subagent') return undefined
      const projections = scope.get('sessionProjections')
      if (projections === undefined) return undefined
      const snapshot = projections.getProjections(agent.session, ['subagent'])
      const identity = snapshot?.values?.subagent
      if (identity?.mode !== 'continuable') return undefined
      const roleId = roleIdFromLabel(identity.label)
      if (roleId === undefined) return undefined
      return readRoles(config).find(candidate => candidate.id === roleId)
    }
    const applyRoleInstructions = agent => {
      if (roleInstructionRegistrations.has(agent.id)) return
      const role = roleOfAgent(agent)
      if (role === undefined || role.instructions.length === 0) return
      const systemPrompt = agent.ctx.get('systemPrompt')
      if (systemPrompt === undefined) return
      roleInstructionRegistrations.set(agent.id, systemPrompt.context({
        name: 'dsh-plus:role-instructions',
        order: systemPrompt.getContextOrder('SUBAGENT_DELEGATION') + 2,
        interpolate: false,
        required: true,
        text: roleInstructionsText(role),
      }))
    }
    // Role denials stay in force when the Subagent roles switch is off, so
    // switching the feature off cannot widen an existing child's tools.
    const applyRoleRestriction = agent => {
      if (roleRestrictions.has(agent.id)) return
      const role = roleOfAgent(agent)
      if (role === undefined || role.denyTools.length === 0) return
      const agentTools = agent.ctx.get('tools')
      if (agentTools === undefined) return
      roleRestrictions.set(agent.id, agentTools.restrict({ deny: role.denyTools }))
    }
    const hideInPreset = agent => {
      const preset = currentPreset(scope, agent)
      const hidden = preset === 'chat' || preset === 'minimal' || preset === 'dsh-plus-read-only'
      const existing = restrictions.get(agent.id)
      if (hidden && existing === undefined) {
        const tools = agent.ctx.get('tools')
        if (tools === undefined) return
        restrictions.set(agent.id, tools.restrict({ deny: [ROLE_TOOL_NAME] }))
      } else if (!hidden && existing !== undefined) {
        existing()
        restrictions.delete(agent.id)
      }
    }
    const syncAgent = agent => {
      try {
        hideInPreset(agent)
      } catch {
        // Visibility is best effort; execute() still refuses Chat and Minimal.
      }
      try {
        applyRoleRestriction(agent)
      } catch (error) {
        scope.logger?.warn?.('dsh-plus: applying role tool restrictions failed', error)
      }
      try {
        applyRoleInstructions(agent)
      } catch (error) {
        scope.logger?.warn?.('dsh-plus: applying role instructions failed', error)
      }
    }
    const syncAgents = () => {
      for (const agent of scope.get('agents')?.list() ?? []) syncAgent(agent)
    }
    syncAgents()
    scope.on('agent/created', ({ agent }) => { syncAgent(agent) }, { global: true })
    scope.on('agent/disposed', ({ agent }) => {
      const disposal = restrictions.get(agent.id)
      if (disposal !== undefined) {
        try { disposal() } catch { /* the agent context already owns the mask */ }
        restrictions.delete(agent.id)
      }
      releaseRoleRegistration(roleRestrictions, agent.id)
      releaseRoleRegistration(roleInstructionRegistrations, agent.id)
    }, { global: true })
    scope.on('session/event', (session, event) => {
      if (event?.type !== 'agent-preset/selected') return
      const agent = scope.get('agents')?.get(session.id)
      if (agent !== undefined) syncAgent(agent)
    }, { global: true })
    scope.effect(() => () => {
      if (refresh === publish) refresh = () => {}
      if (disposeTool !== undefined) {
        disposeTool()
        disposeTool = undefined
      }
      for (const disposal of restrictions.values()) disposal()
      restrictions.clear()
      for (const agentId of [...roleRestrictions.keys()]) releaseRoleRegistration(roleRestrictions, agentId)
      for (const agentId of [...roleInstructionRegistrations.keys()]) releaseRoleRegistration(roleInstructionRegistrations, agentId)
    }, 'dsh-plus: role tool lifecycle')
    publish()
  })
  return { refresh: () => refresh() }
}
