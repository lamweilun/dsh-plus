// Keep alphabetical to match the Settings order; see docs/DETAIL.md#maintenance.
export const FEATURE_DEFAULTS = Object.freeze({
  aiRename: true,
  gitStatus: true,
  globalBehaviour: true,
  memoryVault: true,
  remoteAccess: true,
  richDiagrams: true,
  sessionDelete: true,
  skillCatalog: true,
  subagentRoles: true,
})

export const FEATURE_LABELS = Object.freeze({
  aiRename: 'AI rename',
  gitStatus: 'git status',
  globalBehaviour: 'global behaviour',
  memoryVault: 'memory vault',
  remoteAccess: 'remote access',
  richDiagrams: 'rich diagrams',
  sessionDelete: 'session delete',
  skillCatalog: 'skill catalog',
  subagentRoles: 'subagent roles',
})

const FEATURE_KEYS = Object.keys(FEATURE_DEFAULTS)

/** Error with a stable code and owner-facing message. */
export class FeaturesError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'FeaturesError'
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

function rawFeatures(config) {
  const value = config?.features
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    const current = value.get()
    return objectValue(current) ? current : {}
  }
  return objectValue(value) ? value : {}
}

/**
 * Read the saved feature map, filling missing or malformed values with enabled.
 * @param config - Saved plugin configuration.
 * @returns Every feature mapped to a boolean.
 */
export function readFeatures(config) {
  const raw = rawFeatures(config)
  const features = {}
  for (const key of FEATURE_KEYS) {
    features[key] = typeof raw[key] === 'boolean' ? raw[key] : FEATURE_DEFAULTS[key]
  }
  return features
}

/**
 * Whether a feature is enabled.
 * @param config - Saved plugin configuration.
 * @param key - Feature name.
 * @returns False only when the saved value is false.
 */
export function featureEnabled(config, key) {
  return readFeatures(config)[key]
}

function featurePatch(body) {
  if (!objectValue(body)) throw new FeaturesError('features/invalid', 'A JSON object is required.')
  const entries = Object.entries(body)
  if (entries.length === 0) throw new FeaturesError('features/invalid', 'At least one feature is required.')
  const changes = {}
  for (const [key, value] of entries) {
    if (!Object.hasOwn(FEATURE_DEFAULTS, key)) {
      throw new FeaturesError('features/invalid', `Unknown feature: ${key}`)
    }
    if (typeof value !== 'boolean') {
      throw new FeaturesError('features/invalid', `${key} must be a boolean.`)
    }
    changes[key] = value
  }
  return changes
}

/**
 * Validate and save feature changes, keeping every other configuration field.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 * @param body - Partial map of feature names to booleans.
 * @returns The complete saved feature map.
 */
export async function saveFeatures(ctx, config, body) {
  const changes = featurePatch(body)
  const editor = ctx.get('configEditor')
  const entry = ctx.fiber?.entry
  if (editor === undefined || entry === undefined) {
    throw new FeaturesError('features/config-unavailable', 'This profile cannot save plugin configuration.', 503)
  }
  let saved
  try {
    await editor.edit(entry, current => {
      saved = { ...readFeatures(current), ...changes }
      return { ...current, features: { ...rawFeatures(current), ...changes } }
    })
  } catch (error) {
    throw new FeaturesError('features/save-failed', `The feature configuration could not be saved: ${errorMessage(error)}`, 409)
  }
  return saved ?? readFeatures(config)
}
