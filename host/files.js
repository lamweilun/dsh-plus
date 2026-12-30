import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'
import { lstat, link, mkdir, open, readdir, readFile, realpath, rename, rmdir, stat, unlink } from 'node:fs/promises'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'

export const MAX_INSTRUCTION_BYTES = 1024 * 1024
export const SHIPPED_PROMPT_BUDGET_BYTES = 65536
export const MAX_SKILL_BYTES = 256 * 1024

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const FRONTMATTER_LIMIT = 256 * 1024
const MAX_SKILL_NAME = 64
const MAX_SKILL_KEY = 256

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
 * Match DSH's home resolution: a nonblank $DSH_HOME wins over ~/.dsh.
 * @returns The absolute DSH home path.
 */
export function resolveDshHome() {
  const configured = process.env.DSH_HOME
  const selected = configured !== undefined && configured.trim().length > 0 ? configured : path.join(homedir(), '.dsh')
  return path.resolve(expandHome(selected))
}

function displayPath(resolved, suffix) {
  const defaultHome = path.resolve(path.join(homedir(), '.dsh'))
  const root = path.resolve(resolved)
  return `${root === defaultHome ? '~/.dsh' : '$DSH_HOME'}/${suffix}`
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

function parseFrontmatter(raw) {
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
      let data
      try {
        data = parseYaml(raw.slice(firstLineEnd + 1, lineStart))
      } catch {
        return undefined
      }
      if (data === null || typeof data !== 'object' || Array.isArray(data)) return undefined
      return data
    }
    if (nextNewline < 0) return undefined
    lineStart = nextNewline + 1
  }
  return undefined
}

function validInvocationBoolean(data, key) {
  if (!Object.hasOwn(data, key)) return true
  const value = data[key]
  if (typeof value === 'boolean') return true
  if (value === 1 || value === '1' || value === 0 || value === '0') return true
  return typeof value === 'string' && ['true', 'yes', 'on', 'false', 'no', 'off'].includes(value.toLowerCase())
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
  for (const key of ['disable-model-invocation', 'user-invocable']) {
    if (!validInvocationBoolean(frontmatter, key)) return undefined
  }
  return { name, description }
}

async function readHeader(filePath) {
  const info = await open(filePath, 'r')
  try {
    const buffer = Buffer.alloc(FRONTMATTER_LIMIT)
    const { bytesRead } = await info.read(buffer, 0, FRONTMATTER_LIMIT, 0)
    return buffer.subarray(0, bytesRead).toString('utf8')
  } finally {
    await info.close()
  }
}

async function skillEntry(file, key, form) {
  let resolved
  try {
    resolved = await realpath(file)
    const info = await stat(resolved)
    if (!info.isFile()) return undefined
    const header = await readHeader(resolved)
    const parsed = validSkillHeader(header)
    if (parsed === undefined) return undefined
    return { name: parsed.name, description: parsed.description, path: resolved, key, form }
  } catch {
    return undefined
  }
}

/**
 * List valid skills directly under the DSH-home user skill root.
 * @returns Whether the root exists and the valid skill summaries.
 */
export async function listSkills() {
  const paths = skillPaths()
  const limits = { skillBytes: MAX_SKILL_BYTES }
  let entries
  try {
    entries = await readdir(paths.root, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return { root: paths.root, displayPath: paths.displayPath, exists: false, limits, skills: [] }
    throw error
  }
  entries.sort((left, right) => left.name.localeCompare(right.name))
  const skills = []
  for (const entry of entries) {
    if (!validSkillKeyName(entry.name)) continue
    const full = path.join(paths.root, entry.name)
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
    const skill = await skillEntry(candidate, entry.name, form)
    if (skill !== undefined) skills.push(skill)
  }
  skills.sort((left, right) => left.name.localeCompare(right.name) || left.path.localeCompare(right.path))
  return { root: paths.root, displayPath: paths.displayPath, exists: true, limits, skills }
}

async function hasSkillNamed(name) {
  const paths = skillPaths()
  let entries
  try {
    entries = await readdir(paths.root, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return false
    throw error
  }
  for (const entry of entries) {
    if (entry.name === '.system') continue
    const full = path.join(paths.root, entry.name)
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
    try {
      const header = validSkillHeader(await readHeader(candidate))
      if (header?.name === name) return true
    } catch {
      // An unreadable entry is not a duplicate.
    }
  }
  return false
}

function validSkillKeyName(value) {
  return typeof value === 'string'
    && value.length > 0 && value.length <= MAX_SKILL_KEY
    && value === value.trim()
    && value !== '.' && value !== '..' && value !== '.system'
    && !value.endsWith('.')
    && !value.includes('/') && !value.includes('\\')
    && !/[\u0000-\u001f\u007f]/.test(value)
}

function skillKeyValue(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_SKILL_KEY) {
    throw new FilesError('skill/invalid', 'A skill key is required.')
  }
  if (!validSkillKeyName(value)) {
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

async function locateSkill(key) {
  const paths = skillPaths()
  const entry = path.join(paths.root, key)
  if (path.dirname(path.resolve(entry)) !== path.resolve(paths.root)) {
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

async function loadSkill(key) {
  const located = await locateSkill(key)
  if (located.info.size > MAX_SKILL_BYTES) {
    throw new FilesError('skill/too-large', `The skill file is ${located.info.size} bytes. The editor accepts at most ${MAX_SKILL_BYTES} bytes.`, 413)
  }
  const content = await readFile(located.path, 'utf8')
  const header = validSkillHeader(content)
  if (header === undefined) {
    throw new FilesError('skill/invalid', 'The skill file needs frontmatter with a kebab-case name and a non-empty description.', 409)
  }
  return {
    key,
    form: located.form,
    name: header.name,
    description: header.description,
    content,
    digest: digestOf(content),
    size: Buffer.byteLength(content, 'utf8'),
    path: located.path,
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

/**
 * Read one editable skill from the DSH-home skill root.
 * @param key - Entry name under the skills root.
 * @returns The skill content, digest, and metadata.
 */
export async function readSkill(key) {
  return loadSkill(skillKeyValue(key))
}

/**
 * Create a folder-form skill under the DSH-home skill root.
 * @param input - Skill name, description, and Markdown body.
 * @returns The created skill state.
 */
export async function createSkill(input) {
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
  const paths = skillPaths()
  if (await hasSkillNamed(name)) {
    throw new FilesError('skill/exists', `A skill named "${name}" already exists.`, 409)
  }
  const targetDir = path.join(paths.root, name)
  const entryExists = () => new FilesError('skill/exists', `A skill entry named "${name}" already exists.`, 409)
  if (await pathExists(targetDir) || await pathExists(path.join(paths.root, `${name}.md`))) throw entryExists()
  await mkdir(paths.root, { recursive: true })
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
  return {
    key: name,
    form: 'directory',
    name: header.name,
    description: header.description,
    content,
    digest: digestOf(content),
    size: Buffer.byteLength(content, 'utf8'),
    path: file,
  }
}

/**
 * Save an existing skill with digest checking and an atomic replace.
 * @param input - Skill key, raw SKILL.md content, and the digest from the load.
 * @returns The saved skill state.
 */
export async function saveSkill(input) {
  requireSkillObject(input, 'A skill key, content, and digest are required.')
  const key = skillKeyValue(input.key)
  if (typeof input.content !== 'string') {
    throw new FilesError('skill/invalid', 'Skill content must be text.')
  }
  if (Buffer.byteLength(input.content, 'utf8') > MAX_SKILL_BYTES) {
    throw new FilesError('skill/too-large', `The skill file may be at most ${MAX_SKILL_BYTES} bytes.`, 413)
  }
  const expected = skillDigest(input.digest)
  const current = await loadSkill(key)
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
  const located = await locateSkill(key)
  const temp = await writeTemporary(located.path, input.content, located.info.mode & 0o777, '.SKILL')
  try {
    const again = await locateSkill(key)
    const existing = await readFile(again.path, 'utf8')
    if (digestOf(existing) !== expected) {
      throw new FilesError('skill/changed', 'The skill changed after it was loaded. Reload before saving.', 409)
    }
    await rename(temp, again.path)
  } finally {
    await discard(temp)
  }
  return readSkill(key)
}

/**
 * Delete one skill entry after checking its loaded digest.
 * @param input - Skill key and the digest from the load.
 * @returns Whether the entry was removed and whether its folder was kept.
 */
export async function deleteSkill(input) {
  requireSkillObject(input, 'A skill key and digest are required.')
  const key = skillKeyValue(input.key)
  const expected = skillDigest(input.digest)
  const located = await locateSkill(key)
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
    const dir = path.join(skillPaths().root, key)
    try {
      await rmdir(dir)
    } catch (error) {
      if (error?.code !== 'ENOENT') directoryKept = true
    }
  }
  return { removed: true, directoryKept }
}
