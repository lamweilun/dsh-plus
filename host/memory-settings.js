import { modelCatalog } from './roles.js'

const MAX_FIELD = 256
const DEFAULT_IDLE_MINUTES = 5
const MIN_IDLE_MINUTES = 1
const MAX_IDLE_MINUTES = 60
const SETTING_KEYS = new Set([
  'autoSaveIdle',
  'autoSaveCompaction',
  'autoReadFirstMessage',
  'idleMinutes',
  'provider',
  'model',
  'reasoningEffort',
])

/** Error with a stable code and owner-facing message. */
export class MemorySettingsError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'MemorySettingsError'
    this.code = code
    this.status = status
  }
}

function objectValue(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function rawMemorySettings(config) {
  const value = config?.memory
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    const current = value.get()
    return objectValue(current) ? current : {}
  }
  return objectValue(value) ? value : {}
}

function optionalText(value, field) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new MemorySettingsError('memory/invalid', `${field} must be a string.`)
  const text = value.trim()
  if (text.length > MAX_FIELD) {
    throw new MemorySettingsError('memory/invalid', `${field} may be at most ${MAX_FIELD} characters.`)
  }
  return text
}

function validIdleMinutes(value) {
  return Number.isInteger(value) && value >= MIN_IDLE_MINUTES && value <= MAX_IDLE_MINUTES
}

/**
 * Read saved memory vault settings, filling missing or malformed values with defaults.
 * @param config - Saved plugin configuration.
 * @returns Automatic save/read switches, idle delay, and summarizer route.
 */
export function readMemorySettings(config) {
  const raw = rawMemorySettings(config)
  const provider = typeof raw.provider === 'string' ? raw.provider : ''
  const model = typeof raw.model === 'string' ? raw.model : ''
  const reasoningEffort = typeof raw.reasoningEffort === 'string' ? raw.reasoningEffort : ''
  return {
    autoSaveIdle: typeof raw.autoSaveIdle === 'boolean' ? raw.autoSaveIdle : true,
    autoSaveCompaction: typeof raw.autoSaveCompaction === 'boolean' ? raw.autoSaveCompaction : true,
    autoReadFirstMessage: typeof raw.autoReadFirstMessage === 'boolean' ? raw.autoReadFirstMessage : true,
    idleMinutes: validIdleMinutes(raw.idleMinutes) ? raw.idleMinutes : DEFAULT_IDLE_MINUTES,
    provider,
    model: provider.length === 0 ? '' : model,
    reasoningEffort: provider.length === 0 ? '' : reasoningEffort,
  }
}

async function validateModelRoute(ctx, provider, model, reasoningEffort) {
  if ((provider.length === 0) !== (model.length === 0)) {
    throw new MemorySettingsError('memory/invalid', 'provider and model are both required, or both empty to use the session’s primary model.')
  }
  if (provider.length === 0) return
  const llm = ctx.get('llm')
  if (llm === undefined) throw new MemorySettingsError('memory/unavailable', 'The model catalog is unavailable.', 503)
  let inCatalog
  try {
    inCatalog = await llm.isModelInCatalog(provider, model)
  } catch (error) {
    throw new MemorySettingsError('memory/invalid', `The provider model catalog could not be read: ${errorMessage(error)}`)
  }
  if (!inCatalog) {
    throw new MemorySettingsError('memory/invalid', `${provider}/${model} is not in the provider's live model catalog.`)
  }
  try {
    await llm.resolveCallConfig({
      provider,
      model,
      ...(reasoningEffort.length === 0 ? {} : { reasoningEffort }),
    })
  } catch (error) {
    throw new MemorySettingsError('memory/invalid', `The model route is not available: ${errorMessage(error)}`)
  }
}

/**
 * Validate and save partial memory vault settings.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 * @param body - Partial map of memory settings.
 * @returns The complete saved settings.
 */
export async function saveMemorySettings(ctx, config, body) {
  if (!objectValue(body)) throw new MemorySettingsError('memory/invalid', 'A JSON object is required.')
  const changes = {}
  for (const [key, value] of Object.entries(body)) {
    if (!SETTING_KEYS.has(key)) {
      throw new MemorySettingsError('memory/invalid', `Unknown memory setting: ${key}`)
    }
    if (key === 'autoSaveIdle' || key === 'autoSaveCompaction' || key === 'autoReadFirstMessage') {
      if (typeof value !== 'boolean') {
        throw new MemorySettingsError('memory/invalid', `${key} must be a boolean.`)
      }
      changes[key] = value
      continue
    }
    if (key === 'idleMinutes') {
      if (!validIdleMinutes(value)) {
        throw new MemorySettingsError('memory/invalid', `idleMinutes must be an integer from ${MIN_IDLE_MINUTES} to ${MAX_IDLE_MINUTES}.`)
      }
      changes[key] = value
      continue
    }
    changes[key] = optionalText(value, key)
  }
  if (Object.keys(changes).length === 0) {
    throw new MemorySettingsError('memory/invalid', 'At least one setting is required.')
  }
  const current = readMemorySettings(config)
  const merged = { ...current, ...changes }
  const routeTouched = changes.provider !== undefined || changes.model !== undefined || changes.reasoningEffort !== undefined
  if (merged.provider.length === 0) {
    if ((changes.model ?? '').length > 0 || (changes.reasoningEffort ?? '').length > 0) {
      throw new MemorySettingsError('memory/invalid', 'provider and model are both required, or both empty to use the session’s primary model.')
    }
    if (routeTouched) {
      merged.model = ''
      merged.reasoningEffort = ''
      changes.model = ''
      changes.reasoningEffort = ''
      if (changes.provider === undefined) changes.provider = ''
    }
  } else if (merged.model.length === 0) {
    throw new MemorySettingsError('memory/invalid', 'provider and model are both required, or both empty to use the session’s primary model.')
  }
  if (routeTouched) {
    await validateModelRoute(ctx, merged.provider, merged.model, merged.reasoningEffort)
  }
  const editor = ctx.get('configEditor')
  const entry = ctx.fiber?.entry
  if (editor === undefined || entry === undefined) {
    throw new MemorySettingsError('memory/config-unavailable', 'This profile cannot save plugin configuration.', 503)
  }
  let saved
  try {
    await editor.edit(entry, currentConfig => {
      saved = { ...readMemorySettings(currentConfig), ...changes }
      return { ...currentConfig, memory: { ...rawMemorySettings(currentConfig), ...changes } }
    })
  } catch (error) {
    throw new MemorySettingsError('memory/save-failed', `The memory settings could not be saved: ${errorMessage(error)}`, 409)
  }
  return { settings: saved ?? merged }
}

/**
 * Serve memory settings or one model's valid reasoning efforts.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 * @param query - Request query parameters.
 * @returns Settings and model catalog, or one model's efforts.
 */
export async function memorySettingsEditor(ctx, config, query) {
  const rawProvider = query.get('provider')
  const rawModel = query.get('model')
  if (rawProvider !== null || rawModel !== null) {
    const provider = optionalText(rawProvider, 'provider')
    const model = optionalText(rawModel, 'model')
    if (provider.length === 0 || model.length === 0) {
      throw new MemorySettingsError('memory/invalid', 'provider and model are both required.')
    }
    const llm = ctx.get('llm')
    if (llm === undefined) throw new MemorySettingsError('memory/unavailable', 'The model catalog is unavailable.', 503)
    let info
    try {
      info = await llm.resolveModelInfo(provider, model)
    } catch (error) {
      throw new MemorySettingsError('memory/invalid', `The model route could not be read: ${errorMessage(error)}`)
    }
    return {
      provider,
      model,
      efforts: info.reasoning?.efforts ?? [],
      defaultEffort: info.reasoning?.defaultEffort ?? null,
    }
  }
  let catalog
  try {
    catalog = await modelCatalog(ctx)
  } catch (error) {
    throw new MemorySettingsError('memory/unavailable', errorMessage(error), 503)
  }
  return { settings: readMemorySettings(config), ...catalog }
}
