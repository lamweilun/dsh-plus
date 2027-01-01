import { createHash, randomUUID } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { access, link, lstat, mkdir, open, readdir, readFile, realpath, rename, rmdir, stat, unlink } from 'node:fs/promises'
import { isMap, parse as parseYaml, parseDocument, stringify as stringifyYaml } from 'yaml'

export const MAX_INSTRUCTION_BYTES = 1024 * 1024
export const SHIPPED_PROMPT_BUDGET_BYTES = 65536
export const MAX_SKILL_BYTES = 256 * 1024

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_SKILL_NAME = 64
const MAX_SKILL_KEY = 256
const SKILL_SOURCE_RANKS = Object.freeze({
  'project-dsh': 100,
  'project-agents': 200,
  custom: 300,
  'user-dsh': 400,
  'user-agents': 500,
  bundled: 600,
})

/** Error with a stable code and readable owner-facing message. */
export class FilesError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'FilesError'
    this.code = code
    this.status = status
  }
}

function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homedir(), value.slice(2))
  return value
}

/**
 * Match DSH's home resolution: an explicit value wins, then a nonblank $DSH_HOME, then ~/.dsh.
 * @param configured - Explicit home from skill-filesystem configuration.
 * @returns The absolute DSH home path.
 */
export function resolveDshHome(configured) {
  const selected = configured ?? (nonBlank(process.env.DSH_HOME) ? process.env.DSH_HOME : path.join(homedir(), '.dsh'))
  return path.resolve(expandHome(selected))
}

function displayPath(
  resolved,
  suffix,
  defaultHome = path.join(homedir(), '.dsh'),
  defaultLabel = '~/.dsh',
  envLabel = '$DSH_HOME',
) {
  const defaultRoot = path.resolve(defaultHome)
  const root = path.resolve(resolved)
  return `${root === defaultRoot ? defaultLabel : envLabel}/${suffix}`
}

function tildePath(value) {
  const home = path.resolve(homedir())
  const resolved = path.resolve(value)
  if (resolved === home) return '~'
  if (resolved.startsWith(`${home}${path.sep}`)) return `~${resolved.slice(home.length)}`
  return resolved
}

function nonBlank(value) {
  return typeof value === 'string' && value.trim().length > 0
}

/**
 * Resolve the fixed instruction file and its owner-facing path.
 * @returns The instruction file paths.
 */
export function instructionPaths() {
  const home = resolveDshHome()
  return { path: path.join(home, 'AGENTS.md'), displayPath: displayPath(home, 'AGENTS.md') }
}

/**
 * Resolve the DSH-home user skill root.
 * @returns The skill root and its owner-facing path.
 */
export function skillPaths() {
  const home = resolveDshHome()
  return { root: path.join(home, 'skills'), displayPath: displayPath(home, 'skills') }
}

/**
 * Resolve DSH's shared agent configuration home.
 * @param configured - Explicit home from skill-filesystem configuration.
 * @returns The absolute shared agent home path.
 */
function resolveAgentsHome(configured) {
  const selected = configured ?? (nonBlank(process.env.DSH_AGENTS_HOME) ? process.env.DSH_AGENTS_HOME : path.join(homedir(), '.agents'))
  return path.resolve(expandHome(selected))
}

function agentsDisplayPath(home) {
  return displayPath(
    home,
    'skills',
    path.join(homedir(), '.agents'),
    '~/.agents',
    '$DSH_AGENTS_HOME',
  )
}

function digestOf(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

async function fileState(filePath, display) {
  let info
  try {
    info = await lstat(filePath)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { path: filePath, displayPath: display, exists: false, symlink: false, content: '', digest: null, size: 0 }
    }
    throw error
  }
  if (info.isSymbolicLink()) {
    return { path: filePath, displayPath: display, exists: true, symlink: true, content: '', digest: null, size: info.size }
  }
  if (!info.isFile()) {
    throw new FilesError('instructions/not-file', 'The instruction path is not a regular file.', 409)
  }
  if (info.size > MAX_INSTRUCTION_BYTES) {
    throw new FilesError('instructions/too-large', `AGENTS.md is ${info.size} bytes. The instruction loader accepts at most ${MAX_INSTRUCTION_BYTES} bytes.`, 413)
  }
  const content = await readFile(filePath, 'utf8')
  return {
    path: filePath,
    displayPath: display,
    exists: true,
    symlink: false,
    content,
    digest: digestOf(content),
    size: Buffer.byteLength(content, 'utf8'),
  }
}

/**
 * Read the editable DSH-home AGENTS.md state.
 * @returns Current file state, content, digest, and size.
 */
export async function readInstructions() {
  const paths = instructionPaths()
  return fileState(paths.path, paths.displayPath)
}

async function writeTemporary(filePath, content, mode, prefix = '.AGENTS.md') {
  const temp = path.join(path.dirname(filePath), `${prefix}.${process.pid}.${randomUUID()}.tmp`)
  const info = await open(temp, 'wx', mode)
  try {
    await info.writeFile(content, 'utf8')
    await info.sync()
    await info.close()
  } catch (error) {
    await info.close().catch(() => {})
    await discard(temp)
    throw error
  }
  return temp
}

async function discard(temp) {
  await unlink(temp).catch(() => {})
}

async function createWithoutOverwrite(filePath, content, mode) {
  const temp = await writeTemporary(filePath, content, mode)
  try {
    try {
      await link(temp, filePath)
    } catch (error) {
      if (error?.code === 'EEXIST') {
        throw new FilesError('instructions/changed', 'AGENTS.md appeared after it was loaded. Reload and try again.', 409)
      }
      throw error
    }
  } finally {
    await discard(temp)
  }
}

async function replaceExpected(filePath, content, expectedDigest, mode) {
  const temp = await writeTemporary(filePath, content, mode)
  try {
    let info
    try {
      info = await lstat(filePath)
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new FilesError('instructions/changed', 'AGENTS.md disappeared after it was loaded. Reload and try again.', 409)
      }
      throw error
    }
    if (info.isSymbolicLink()) {
      throw new FilesError('instructions/symlink', 'AGENTS.md is a symbolic link. Editing is disabled.', 409)
    }
    if (!info.isFile()) {
      throw new FilesError('instructions/not-file', 'The instruction path is not a regular file.', 409)
    }
    const current = await readFile(filePath, 'utf8')
    if (digestOf(current) !== expectedDigest) {
      throw new FilesError('instructions/changed', 'AGENTS.md changed after it was loaded. Reload and try again.', 409)
    }
    await rename(temp, filePath)
  } finally {
    await discard(temp)
  }
}

/**
 * Save AGENTS.md with digest checking, exclusive create, and atomic replace.
 * @param content - Raw Markdown content.
 * @param expectedDigest - Digest from the load, or null for a missing file.
 * @returns The saved file state.
 */
export async function writeInstructions(content, expectedDigest) {
  if (typeof content !== 'string') {
    throw new FilesError('instructions/invalid', 'AGENTS.md content must be text.')
  }
  if (Buffer.byteLength(content, 'utf8') > MAX_INSTRUCTION_BYTES) {
    throw new FilesError('instructions/too-large', `AGENTS.md may be at most ${MAX_INSTRUCTION_BYTES} bytes.`, 413)
  }
  if (expectedDigest !== null && !/^[a-f0-9]{64}$/.test(expectedDigest)) {
    throw new FilesError('instructions/invalid', 'A load digest is required to save AGENTS.md.')
  }
  const paths = instructionPaths()
  const current = await fileState(paths.path, paths.displayPath)
  if (current.symlink) {
    throw new FilesError('instructions/symlink', 'AGENTS.md is a symbolic link. Editing is disabled.', 409)
  }
  if (expectedDigest === null) {
    if (current.exists) {
      throw new FilesError('instructions/changed', 'AGENTS.md now exists. Reload before saving.', 409)
    }
    await mkdir(path.dirname(paths.path), { recursive: true })
    await createWithoutOverwrite(paths.path, content, 0o644)
  } else {
    if (!current.exists) {
      throw new FilesError('instructions/changed', 'AGENTS.md no longer exists. Reload before saving.', 409)
    }
    if (current.digest !== expectedDigest) {
      throw new FilesError('instructions/changed', 'AGENTS.md changed after it was loaded. Reload and try again.', 409)
    }
    const info = await stat(paths.path)
    await replaceExpected(paths.path, content, expectedDigest, info.mode & 0o777)
  }
  return fileState(paths.path, paths.displayPath)
}

function frontmatterBounds(raw) {
  const firstLineEnd = raw.indexOf('\n')
  if (firstLineEnd < 0) return undefined
  const firstLine = raw.slice(0, firstLineEnd).replace(/\r$/, '')
  if (firstLine !== '---') return undefined
  let lineStart = firstLineEnd + 1
  while (lineStart <= raw.length) {
    const nextNewline = raw.indexOf('\n', lineStart)
    const lineEnd = nextNewline < 0 ? raw.length : nextNewline
    const line = raw.slice(lineStart, lineEnd).replace(/\r$/, '')
    if (line === '---') {
      return {
        yamlStart: firstLineEnd + 1,
        yamlEnd: lineStart,
      }
    }
    if (nextNewline < 0) return undefined
    lineStart = nextNewline + 1
  }
  return undefined
}

function parseFrontmatter(raw) {
  const bounds = frontmatterBounds(raw)
  if (bounds === undefined) return undefined
  let data
  try {
    data = parseYaml(raw.slice(bounds.yamlStart, bounds.yamlEnd))
  } catch {
    return undefined
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return undefined
  return data
}

function invocationBoolean(data, key) {
  if (!Object.hasOwn(data, key)) return undefined
  const value = data[key]
  if (typeof value === 'boolean') return value
  if (value === 1 || value === '1') return true
  if (value === 0 || value === '0') return false
  if (typeof value !== 'string') return undefined
  switch (value.toLowerCase()) {
    case 'true':
    case 'yes':
    case 'on':
      return true
    case 'false':
    case 'no':
    case 'off':
      return false
    default:
      return undefined
  }
}

function validSkillHeader(content) {
  const frontmatter = parseFrontmatter(content)
  if (frontmatter === undefined) return undefined
  const { name, description } = frontmatter
  if (typeof name !== 'string' || name.length === 0 || typeof description !== 'string' || description.length === 0) return undefined
  if (!SKILL_NAME.test(name)) return undefined
  for (const legacy of ['disableModelInvocation', 'modelInvocable', 'userInvocable']) {
    if (Object.hasOwn(frontmatter, legacy)) return undefined
  }
  const disableModelInvocation = invocationBoolean(frontmatter, 'disable-model-invocation')
  const userInvocable = invocationBoolean(frontmatter, 'user-invocable')
  for (const [key, value] of [
    ['disable-model-invocation', disableModelInvocation],
    ['user-invocable', userInvocable],
  ]) {
    if (Object.hasOwn(frontmatter, key) && value === undefined) return undefined
  }
  return {
    name,
    description,
    modelInvocable: disableModelInvocation !== true,
    userInvocable: userInvocable !== false,
  }
}

async function canWriteDirectory(directory) {
  try {
    await access(directory, fsConstants.W_OK)
    return true
  } catch {
    return false
  }
}

async function readHeader(filePath) {
  const handle = await open(filePath, 'r')
  try {
    const buffer = Buffer.alloc(MAX_SKILL_BYTES)
    const { bytesRead } = await handle.read(buffer, 0, MAX_SKILL_BYTES, 0)
    return buffer.subarray(0, bytesRead).toString('utf8')
  } finally {
    await handle.close()
  }
}

async function skillEntry(file, key, form, root) {
  let resolved
  try {
    resolved = await realpath(file)
    const info = await stat(resolved)
    if (!info.isFile() || info.size > MAX_SKILL_BYTES) return undefined
    const parsed = validSkillHeader(await readFile(resolved, 'utf8'))
    if (parsed === undefined) return undefined
    return {
      root: root.path,
      key,
      form,
      name: parsed.name,
      description: parsed.description,
      path: resolved,
      modelInvocable: parsed.modelInvocable,
      userInvocable: parsed.userInvocable,
      disabled: !parsed.modelInvocable && !parsed.userInvocable,
      readOnly: !(await canWriteDirectory(path.dirname(resolved))),
    }
  } catch {
    return undefined
  }
}

function readSkillFilesystemConfigs(ctx) {
  const configs = []
  const collect = (entry, config) => {
    if (entry?.options?.name !== '@deepseek-ai/dsh-skill-filesystem') return
    if (config === null || typeof config !== 'object') return
    configs.push(config)
  }
  const runtimeEntries = ctx?.registry?.entries?.()
  if (runtimeEntries !== undefined) {
    for (const [, runtime] of runtimeEntries) {
      for (const fiber of runtime?.fibers ?? []) {
        if (fiber?.uid === null || fiber?.entry === undefined) continue
        collect(fiber.entry, fiber.effectiveConfig ?? fiber.entry.options?.config)
      }
    }
  }
  if (configs.length === 0) {
    const loader = ctx?.get?.('loader')
    if (loader !== undefined && typeof loader.entries === 'function') {
      try {
        for (const entry of loader.entries()) collect(entry, entry?.options?.config)
      } catch {
        // Loader inspection is optional; default roots still apply.
      }
    }
  }
  return configs
}

async function candidateWorkingDirectories(ctx) {
  const found = []
  const add = value => {
    if (nonBlank(value) && path.isAbsolute(value)) found.push(path.resolve(value))
  }
  const registry = ctx?.get?.('workspaceRegistry')
  if (registry !== undefined) {
    try {
      for (const workspace of registry.list()) {
        const environment = registry.environments?.get?.(workspace.defaultEnvironmentId)
        for (const resource of environment?.resources ?? []) {
          if (resource?.kind === 'dir') add(resource.path)
        }
      }
    } catch {
      // A workspace registry that is still starting contributes no project roots.
    }
  }
  const workingDirectory = ctx?.get?.('workingDirectory')
  if (workingDirectory !== undefined) {
    add(workingDirectory.defaultDirectory)
    const agents = ctx?.get?.('agents')
    if (typeof agents?.list === 'function') {
      try {
        for (const agent of agents.list()) {
          try {
            add(workingDirectory.get(agent.session))
          } catch {
            // A session without a resolved working directory is skipped.
          }
        }
      } catch {
        // Agent enumeration is best effort.
      }
    }
  }
  const sessionQuery = ctx?.get?.('sessionQuery')
  if (sessionQuery !== undefined && typeof sessionQuery.listSessions === 'function') {
    try {
      for (const session of await sessionQuery.listSessions()) {
        add(session?.header?.cwd)
      }
    } catch {
      // An unavailable session query leaves project roots to workspaces and live agents.
    }
  }
  return [...new Set(found)]
}

async function nearestProjectRoot(start) {
  const origin = path.resolve(start)
  let current = origin
  while (true) {
    try {
      await stat(path.join(current, '.git'))
      return current
    } catch {
      // Continue walking to the filesystem root, matching DSH's .git probe.
    }
    const parent = path.dirname(current)
    if (parent === current) return origin
    current = parent
  }
}

async function canonicalRootPath(value) {
  const resolved = path.resolve(value)
  try {
    return await realpath(resolved)
  } catch {
    return resolved
  }
}

/**
 * Resolve every local filesystem folder DSH's skill provider may scan.
 * @param ctx - Host context used to read workspaces, sessions, and active skill-filesystem configs.
 * @returns Folders sorted by DSH priority, one entry per path.
 */
export async function resolveSkillRoots(ctx) {
  const roots = new Map()
  const addRoot = (source, value, options = {}) => {
    if (!nonBlank(value)) return
    const resolved = path.resolve(value)
    const rank = SKILL_SOURCE_RANKS[source]
    const existing = roots.get(resolved)
    if (existing !== undefined && existing.rank <= rank) return
    roots.set(resolved, {
      path: resolved,
      source,
      rank,
      displayPath: options.displayPath ?? tildePath(resolved),
      skipSystem: options.skipSystem === true,
    })
  }

  const configs = readSkillFilesystemConfigs(ctx)
  const effectiveConfigs = configs.length === 0 ? [{}] : configs
  const includeDefaultRoots = effectiveConfigs.some(config => config.includeDefaultRoots !== false)

  if (includeDefaultRoots) {
    for (const directory of await candidateWorkingDirectories(ctx)) {
      const projectRoot = await nearestProjectRoot(directory)
      addRoot('project-dsh', path.join(projectRoot, '.dsh', 'skills'))
      addRoot('project-agents', path.join(projectRoot, '.agents', 'skills'))
    }
  }

  for (const config of effectiveConfigs) {
    if (Array.isArray(config.customSkillDirs)) {
      for (const directory of config.customSkillDirs) addRoot('custom', directory)
    }
    if (nonBlank(config.bundledSkillDir)) {
      addRoot('bundled', config.bundledSkillDir)
    } else if (config.includeDefaultRoots !== false && nonBlank(process.env.DSH_BUNDLED_SKILL_DIR)) {
      addRoot('bundled', process.env.DSH_BUNDLED_SKILL_DIR)
    }
  }

  for (const config of effectiveConfigs) {
    if (config.includeDefaultRoots === false) continue
    const dshHome = resolveDshHome(nonBlank(config.dshHome) ? config.dshHome : undefined)
    addRoot('user-dsh', path.join(dshHome, 'skills'), {
      skipSystem: true,
      displayPath: displayPath(dshHome, 'skills'),
    })
    const agentsHome = resolveAgentsHome(nonBlank(config.agentsHome) ? config.agentsHome : undefined)
    addRoot('user-agents', path.join(agentsHome, 'skills'), { displayPath: agentsDisplayPath(agentsHome) })
  }

  const deduped = new Map()
  for (const root of roots.values()) {
    const canonical = await canonicalRootPath(root.path)
    const existing = deduped.get(canonical)
    if (existing === undefined || root.rank < existing.rank) {
      deduped.set(canonical, { ...root, path: canonical })
    }
  }
  return [...deduped.values()].sort((left, right) => left.rank - right.rank || left.path.localeCompare(right.path))
}

async function scanSkillRoot(root) {
  const skills = []
  let entries
  try {
    entries = await readdir(root.path, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return { root, exists: false, skills }
    return { root, exists: false, error: error instanceof Error ? error.message : String(error), skills }
  }
  entries.sort((left, right) => left.name.localeCompare(right.name))
  for (const entry of entries) {
    if (root.skipSystem && entry.name === '.system') continue
    if (!validSkillKeyName(entry.name, root.skipSystem)) continue
    const full = path.join(root.path, entry.name)
    const info = await lstat(full).catch(() => undefined)
    if (info === undefined || info.isSymbolicLink()) continue
    let candidate
    let form
    if (info.isDirectory()) {
      candidate = path.join(full, 'SKILL.md')
      form = 'directory'
    } else if (info.isFile() && entry.name.endsWith('.md')) {
      candidate = full
      form = 'file'
    } else {
      continue
    }
    const target = await lstat(candidate).catch(() => undefined)
    if (target === undefined || target.isSymbolicLink() || !target.isFile() || target.size > MAX_SKILL_BYTES) continue
    const skill = await skillEntry(candidate, entry.name, form, root)
    if (skill !== undefined) skills.push(skill)
  }
  return { root, exists: true, skills }
}

/**
 * List valid skills directly under every local filesystem skill root DSH scans.
 * @param ctx - Host context used to locate workspace and preset custom roots.
 * @returns Root metadata, the default creation folder, limits, and skill summaries.
 */
export async function listSkills(ctx) {
  const roots = await resolveSkillRoots(ctx)
  const rootViews = []
  const skills = []
  const rootOrder = new Map()
  const defaultRootPath = path.resolve(skillPaths().root)
  let defaultExists = false
  for (const [index, root] of roots.entries()) {
    rootOrder.set(root.path, index)
    const scanned = await scanSkillRoot(root)
    if (root.path === defaultRootPath) defaultExists = scanned.exists
    rootViews.push({
      path: root.path,
      source: root.source,
      displayPath: root.displayPath,
      ...scanned.error === undefined ? {} : { error: scanned.error },
    })
    skills.push(...scanned.skills)
  }
  skills.sort((left, right) => (
    (rootOrder.get(left.root) ?? 0) - (rootOrder.get(right.root) ?? 0)
    || left.name.localeCompare(right.name)
    || left.path.localeCompare(right.path)
  ))
  const paths = skillPaths()
  const limits = { skillBytes: MAX_SKILL_BYTES }
  return {
    root: paths.root,
    displayPath: paths.displayPath,
    exists: defaultExists,
    roots: rootViews,
    limits,
    skills,
  }
}

async function hasSkillNamed(root, name) {
  let entries
  try {
    entries = await readdir(root.path, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    throw error
  }
  for (const entry of entries) {
    if (root.skipSystem && entry.name === '.system') continue
    const full = path.join(root.path, entry.name)
    const info = await stat(full).catch(() => undefined)
    if (info === undefined) continue
    let candidate
    if (info.isDirectory()) {
      candidate = path.join(full, 'SKILL.md')
    } else if (info.isFile() && entry.name.endsWith('.md')) {
      candidate = full
    } else {
      continue
    }
    const candidateInfo = await stat(candidate).catch(() => undefined)
    if (candidateInfo === undefined || !candidateInfo.isFile()) continue
    try {
      const header = validSkillHeader(await readHeader(candidate))
      if (header?.name === name) return true
    } catch {
      // An unreadable entry is not a duplicate.
    }
  }
  return false
}

function validSkillKeyName(value, skipSystem = false) {
  return typeof value === 'string'
    && value.length > 0 && value.length <= MAX_SKILL_KEY
    && value === value.trim()
    && value !== '.' && value !== '..' && (!skipSystem || value !== '.system')
    && !value.endsWith('.')
    && !value.includes('/') && !value.includes('\\')
    && !/[\u0000-\u001f\u007f]/.test(value)
}

function skillKeyValue(value, skipSystem = false) {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_SKILL_KEY) {
    throw new FilesError('skill/invalid', 'A skill key is required.')
  }
  if (!validSkillKeyName(value, skipSystem)) {
    throw new FilesError('skill/invalid', 'The skill key must be a single file name in the skills folder.')
  }
  return value
}

function skillDigest(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) {
    throw new FilesError('skill/invalid', 'A load digest is required to save or delete a skill.')
  }
  return value
}

async function pathExists(target) {
  try {
    await lstat(target)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    throw error
  }
}

async function requireSkillRoot(ctx, value) {
  if (!nonBlank(value)) {
    throw new FilesError('skill/invalid', 'A skill folder is required.')
  }
  const resolved = path.resolve(value)
  const roots = await resolveSkillRoots(ctx)
  const root = roots.find(candidate => candidate.path === resolved)
  if (root === undefined) {
    throw new FilesError('skill/root', 'The skill folder is not one of the folders DSH scans.', 400)
  }
  return root
}

async function locateSkill(root, key) {
  const entry = path.join(root.path, key)
  if (path.dirname(path.resolve(entry)) !== path.resolve(root.path)) {
    throw new FilesError('skill/invalid', 'The skill key must be a single file name in the skills folder.')
  }
  let info
  try {
    info = await lstat(entry)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new FilesError('skill/not-found', 'The skill was not found. It may have been removed.', 404)
    }
    throw error
  }
  if (info.isSymbolicLink()) {
    throw new FilesError('skill/symlink', 'This skill path is a symbolic link. Editing is disabled.', 409)
  }
  if (info.isDirectory()) {
    const file = path.join(entry, 'SKILL.md')
    let fileInfo
    try {
      fileInfo = await lstat(file)
    } catch (error) {
      if (error?.code === 'ENOENT') {
        throw new FilesError('skill/not-found', 'The skill file was not found. It may have been removed.', 404)
      }
      throw error
    }
    if (fileInfo.isSymbolicLink()) {
      throw new FilesError('skill/symlink', 'This skill file is a symbolic link. Editing is disabled.', 409)
    }
    if (!fileInfo.isFile()) {
      throw new FilesError('skill/not-file', 'The skill path is not a regular file.', 409)
    }
    return { key, form: 'directory', path: file, info: fileInfo }
  }
  if (info.isFile()) {
    if (!key.endsWith('.md')) {
      throw new FilesError('skill/not-file', 'A skill file must end in .md.', 409)
    }
    return { key, form: 'file', path: entry, info }
  }
  throw new FilesError('skill/not-file', 'The skill path is not a regular file.', 409)
}

function requireSkillObject(input, message) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new FilesError('skill/invalid', message)
  }
}

async function loadSkill(root, key) {
  const located = await locateSkill(root, key)
  if (located.info.size > MAX_SKILL_BYTES) {
    throw new FilesError('skill/too-large', `The skill file is ${located.info.size} bytes. The editor accepts at most ${MAX_SKILL_BYTES} bytes.`, 413)
  }
  const content = await readFile(located.path, 'utf8')
  const header = validSkillHeader(content)
  if (header === undefined) {
    throw new FilesError('skill/invalid', 'The skill file needs frontmatter with a kebab-case name and a non-empty description.', 409)
  }
  return {
    root: root.path,
    key,
    form: located.form,
    name: header.name,
    description: header.description,
    content,
    digest: digestOf(content),
    size: Buffer.byteLength(content, 'utf8'),
    path: located.path,
    modelInvocable: header.modelInvocable,
    userInvocable: header.userInvocable,
    disabled: !header.modelInvocable && !header.userInvocable,
    readOnly: !(await canWriteDirectory(path.dirname(located.path))),
  }
}

function skillNameValue(value) {
  if (typeof value !== 'string') throw new FilesError('skill/invalid', 'The skill name must be text.')
  const name = value.trim()
  if (!SKILL_NAME.test(name) || name.length > MAX_SKILL_NAME) {
    throw new FilesError('skill/invalid', 'Skill names use lower-case letters, digits, and single hyphens, at most 64 characters.')
  }
  return name
}

function skillDescriptionValue(value) {
  if (typeof value !== 'string') throw new FilesError('skill/invalid', 'The skill description must be text.')
  const description = value.trim()
  if (description.length === 0) throw new FilesError('skill/invalid', 'A skill needs a description.')
  return description
}

function skillFileContent(name, description, body) {
  const frontmatter = stringifyYaml({ name, description }).trimEnd()
  const text = body.trim()
  return text.length === 0 ? `---\n${frontmatter}\n---\n` : `---\n${frontmatter}\n---\n\n${text}\n`
}

function setSkillDisabled(content, disabled) {
  const bounds = frontmatterBounds(content)
  if (bounds === undefined) {
    throw new FilesError('skill/invalid', 'The skill file needs valid YAML frontmatter.', 409)
  }
  let document
  try {
    document = parseDocument(content.slice(bounds.yamlStart, bounds.yamlEnd))
  } catch {
    throw new FilesError('skill/invalid', 'The skill file needs valid YAML frontmatter.', 409)
  }
  if (document.errors.length > 0 || !isMap(document.contents)) {
    throw new FilesError('skill/invalid', 'The skill file needs valid YAML frontmatter.', 409)
  }
  if (disabled) {
    document.set('disable-model-invocation', true)
    document.set('user-invocable', false)
  } else {
    document.delete('disable-model-invocation')
    document.delete('user-invocable')
  }
  let yaml = String(document)
  if (!yaml.endsWith('\n')) yaml += '\n'
  return `${content.slice(0, bounds.yamlStart)}${yaml}${content.slice(bounds.yamlEnd)}`
}

function readOnlyError() {
  return new FilesError('skill/read-only', 'This skill is in a read-only folder and cannot be changed.', 409)
}

async function assertWritable(located) {
  if (!(await canWriteDirectory(path.dirname(located.path)))) throw readOnlyError()
}

async function replaceSkillContent(root, key, content, expectedDigest) {
  const located = await locateSkill(root, key)
  await assertWritable(located)
  const temp = await writeTemporary(located.path, content, located.info.mode & 0o777, '.SKILL')
  try {
    const again = await locateSkill(root, key)
    const existing = await readFile(again.path, 'utf8')
    if (digestOf(existing) !== expectedDigest) {
      throw new FilesError('skill/changed', 'The skill changed after it was loaded. Reload before saving.', 409)
    }
    await rename(temp, again.path)
  } finally {
    await discard(temp)
  }
}

/**
 * Read one skill from a scanned skill root.
 * @param ctx - Host context used to validate the skill root.
 * @param input - Skill folder and entry name.
 * @returns The skill content, digest, and metadata.
 */
export async function readSkill(ctx, input) {
  requireSkillObject(input, 'A skill folder and key are required.')
  const root = await requireSkillRoot(ctx, input.root)
  const key = skillKeyValue(input.key, root.skipSystem)
  return loadSkill(root, key)
}

/**
 * Create a folder-form skill under the DSH-home skill root.
 * @param ctx - Host context used to validate the DSH-home root.
 * @param input - Skill name, description, and Markdown body.
 * @returns The created skill state.
 */
export async function createSkill(ctx, input) {
  requireSkillObject(input, 'A skill name, description, and body are required.')
  const name = skillNameValue(input.name)
  const description = skillDescriptionValue(input.description)
  if (typeof input.body !== 'string') throw new FilesError('skill/invalid', 'The skill body must be text.')
  const content = skillFileContent(name, description, input.body)
  if (Buffer.byteLength(content, 'utf8') > MAX_SKILL_BYTES) {
    throw new FilesError('skill/too-large', `The skill file may be at most ${MAX_SKILL_BYTES} bytes.`, 413)
  }
  const header = validSkillHeader(content)
  if (header === undefined || header.name !== name) {
    throw new FilesError('skill/invalid', 'The skill frontmatter is not valid.')
  }
  const root = await requireSkillRoot(ctx, skillPaths().root)
  if (await hasSkillNamed(root, name)) {
    throw new FilesError('skill/exists', `A skill named "${name}" already exists.`, 409)
  }
  const targetDir = path.join(root.path, name)
  const entryExists = () => new FilesError('skill/exists', `A skill entry named "${name}" already exists.`, 409)
  if (await pathExists(targetDir) || await pathExists(path.join(root.path, `${name}.md`))) throw entryExists()
  await mkdir(root.path, { recursive: true })
  let createdDir = false
  const file = path.join(targetDir, 'SKILL.md')
  try {
    try {
      await mkdir(targetDir)
      createdDir = true
    } catch (error) {
      if (error?.code === 'EEXIST') throw entryExists()
      throw error
    }
    const temp = await writeTemporary(file, content, 0o644, '.SKILL')
    try {
      try {
        await link(temp, file)
      } catch (error) {
        if (error?.code === 'EEXIST') throw entryExists()
        throw error
      }
    } finally {
      await discard(temp)
    }
  } catch (error) {
    if (createdDir) await rmdir(targetDir).catch(() => {})
    throw error
  }
  return loadSkill(root, name)
}

/**
 * Save an existing skill with digest checking and an atomic replace.
 * @param ctx - Host context used to validate the skill root.
 * @param input - Skill folder, key, raw SKILL.md content, and the digest from the load.
 * @returns The saved skill state.
 */
export async function saveSkill(ctx, input) {
  requireSkillObject(input, 'A skill key, content, and digest are required.')
  const root = await requireSkillRoot(ctx, input.root)
  const key = skillKeyValue(input.key, root.skipSystem)
  if (typeof input.content !== 'string') {
    throw new FilesError('skill/invalid', 'Skill content must be text.')
  }
  if (Buffer.byteLength(input.content, 'utf8') > MAX_SKILL_BYTES) {
    throw new FilesError('skill/too-large', `The skill file may be at most ${MAX_SKILL_BYTES} bytes.`, 413)
  }
  const expected = skillDigest(input.digest)
  const current = await loadSkill(root, key)
  if (current.digest !== expected) {
    throw new FilesError('skill/changed', 'The skill changed after it was loaded. Reload before saving.', 409)
  }
  const header = validSkillHeader(input.content)
  if (header === undefined) {
    throw new FilesError('skill/invalid', 'The skill file needs frontmatter with a kebab-case name and a non-empty description.')
  }
  if (header.name !== current.name) {
    throw new FilesError('skill/invalid', 'Changing a skill name is not supported. Delete the skill and create a new one to rename it.')
  }
  await replaceSkillContent(root, key, input.content, expected)
  return loadSkill(root, key)
}

/**
 * Change whether the model and the user may invoke one skill.
 * @param ctx - Host context used to validate the skill root.
 * @param input - Skill folder, key, and desired disabled state.
 * @returns The updated skill state.
 */
export async function toggleSkill(ctx, input) {
  requireSkillObject(input, 'A skill folder, key, and disabled state are required.')
  const root = await requireSkillRoot(ctx, input.root)
  const key = skillKeyValue(input.key, root.skipSystem)
  if (typeof input.disabled !== 'boolean') {
    throw new FilesError('skill/invalid', 'disabled must be a boolean.')
  }
  const current = await loadSkill(root, key)
  if (current.readOnly) throw readOnlyError()
  const fullyEnabled = current.modelInvocable && current.userInvocable
  if (input.disabled ? current.disabled : fullyEnabled) return current
  const next = setSkillDisabled(current.content, input.disabled)
  const header = validSkillHeader(next)
  if (header === undefined || header.name !== current.name) {
    throw new FilesError('skill/invalid', 'The skill frontmatter could not be updated.')
  }
  await replaceSkillContent(root, key, next, current.digest)
  return loadSkill(root, key)
}

/**
 * Delete one skill entry after checking its loaded digest.
 * @param ctx - Host context used to validate the skill root.
 * @param input - Skill folder, key, and the digest from the load.
 * @returns Whether the entry was removed and whether its folder was kept.
 */
export async function deleteSkill(ctx, input) {
  requireSkillObject(input, 'A skill key and digest are required.')
  const root = await requireSkillRoot(ctx, input.root)
  const key = skillKeyValue(input.key, root.skipSystem)
  const expected = skillDigest(input.digest)
  const located = await locateSkill(root, key)
  await assertWritable(located)
  if (located.info.size > MAX_SKILL_BYTES) {
    throw new FilesError('skill/changed', 'The skill changed after it was loaded. Reload before deleting.', 409)
  }
  const existing = await readFile(located.path, 'utf8')
  if (digestOf(existing) !== expected) {
    throw new FilesError('skill/changed', 'The skill changed after it was loaded. Reload before deleting.', 409)
  }
  try {
    await unlink(located.path)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new FilesError('skill/not-found', 'The skill was not found. It may have been removed.', 404)
    }
    throw error
  }
  let directoryKept = false
  if (located.form === 'directory') {
    const dir = path.join(root.path, key)
    try {
      await rmdir(dir)
    } catch (error) {
      if (error?.code !== 'ENOENT') directoryKept = true
    }
  }
  return { removed: true, directoryKept }
}
