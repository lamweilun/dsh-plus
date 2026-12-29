import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'
import { lstat, link, mkdir, open, readdir, readFile, realpath, rename, stat, unlink } from 'node:fs/promises'
import { parse as parseYaml } from 'yaml'

export const MAX_INSTRUCTION_BYTES = 1024 * 1024
export const SHIPPED_PROMPT_BUDGET_BYTES = 65536

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const FRONTMATTER_LIMIT = 256 * 1024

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

async function writeTemporary(filePath, content, mode) {
  const temp = path.join(path.dirname(filePath), `.AGENTS.md.${process.pid}.${randomUUID()}.tmp`)
  const info = await open(temp, 'wx', mode)
  try {
    await info.writeFile(content, 'utf8')
    await info.sync()
  } finally {
    await info.close()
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

async function skillEntry(file) {
  let resolved
  try {
    resolved = await realpath(file)
    const info = await stat(resolved)
    if (!info.isFile()) return undefined
    const header = await readHeader(resolved)
    const parsed = validSkillHeader(header)
    if (parsed === undefined) return undefined
    return { name: parsed.name, description: parsed.description, path: resolved }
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
  let entries
  try {
    entries = await readdir(paths.root, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return { root: paths.root, displayPath: paths.displayPath, exists: false, skills: [] }
    throw error
  }
  entries.sort((left, right) => left.name.localeCompare(right.name))
  const skills = []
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
    const skill = await skillEntry(candidate)
    if (skill !== undefined) skills.push(skill)
  }
  skills.sort((left, right) => left.name.localeCompare(right.name) || left.path.localeCompare(right.path))
  return { root: paths.root, displayPath: paths.displayPath, exists: true, skills }
}
