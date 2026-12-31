import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const MAX_PATHS = 32
const MAX_PATH_LENGTH = 4096
const GIT_TIMEOUT_MS = 5000
const GIT_MAX_BUFFER = 1024 * 1024
const DIFF_ARGS = ['diff', '--no-ext-diff', '--no-textconv', '--numstat']
const GIT_CLEARED = new Set([
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT',
  'GIT_CEILING_DIRECTORIES', 'GIT_PREFIX', 'GIT_SHALLOW_FILE', 'GIT_GRAFT_FILE',
  'GIT_REPLACE_REF_BASE', 'GIT_ATTR_SOURCE', 'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_SYSTEM',
  'GIT_DISCOVERY_ACROSS_FILESYSTEM',
])
const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !GIT_CLEARED.has(key))),
  GIT_TERMINAL_PROMPT: '0',
  GIT_OPTIONAL_LOCKS: '0',
  GIT_NO_LAZY_FETCH: '1',
  LC_ALL: 'C',
}
const GIT_PREFIX = [
  '--no-pager',
  '--no-optional-locks',
  '-c', 'core.hooksPath=/dev/null',
  '-c', 'core.fsmonitor=false',
  '-c', 'log.showSignature=false',
]

/** Error with a stable code and owner-facing message. */
export class GitStatusError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'GitStatusError'
    this.code = code
    this.status = status
  }
}

function isNotRepository(error) {
  if (error?.code !== 128) return false
  const text = `${error?.stderr ?? ''}\n${error?.message ?? ''}`
  return /not a git repository/i.test(text) || /must be run in a work tree/i.test(text)
}

function gitFailure(error) {
  if (error?.code === 'ENOENT') return 'Git is not installed or not on PATH.'
  if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'Git printed too much output.'
  if (error?.killed || error?.signal) return 'Git did not finish in time.'
  const stderr = String(error?.stderr ?? '').trim()
  if (stderr !== '') return stderr.split(/\r?\n/, 1)[0].slice(0, 300)
  return 'Git failed.'
}

function failedStatus(dir, error) {
  if (isNotRepository(error)) return { path: dir, state: 'not-repo' }
  return { path: dir, state: 'error', message: gitFailure(error) }
}

function git(dir, args) {
  return execFileAsync('git', [...GIT_PREFIX, '-C', dir, ...args], {
    encoding: 'utf8',
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER,
    windowsHide: true,
    env: GIT_ENV,
  })
}

/**
 * Parse the branch and change counts of `git status --porcelain=v2 --branch`.
 * @param text - status output.
 * @returns Branch facts and changed/untracked file counts.
 */
export function parsePorcelainV2(text) {
  let branch
  let oid
  let upstream
  let ahead = 0
  let behind = 0
  let modified = 0
  let untracked = 0
  let detached = false
  for (const line of String(text).split(/\r?\n/)) {
    if (line === '') continue
    if (line.startsWith('# branch.head ')) {
      branch = line.slice('# branch.head '.length)
      detached = branch === '(detached)'
    } else if (line.startsWith('# branch.oid ')) {
      oid = line.slice('# branch.oid '.length)
    } else if (line.startsWith('# branch.upstream ')) {
      upstream = line.slice('# branch.upstream '.length)
    } else if (line.startsWith('# branch.ab ')) {
      const match = /^# branch\.ab \+(\d+) -(\d+)$/.exec(line)
      if (match !== null) {
        ahead = Number(match[1])
        behind = Number(match[2])
      }
    } else if (line.startsWith('1 ') || line.startsWith('2 ') || line.startsWith('u ')) {
      modified += 1
    } else if (line.startsWith('? ')) {
      untracked += 1
    }
  }
  return { branch, oid, upstream, ahead, behind, modified, untracked, detached }
}

/**
 * Sum the added and deleted lines of `git diff --numstat`.
 * @param text - numstat output.
 * @returns Added and deleted line counts; binary files are ignored.
 */
export function parseNumstat(text) {
  let additions = 0
  let deletions = 0
  for (const line of String(text).split(/\r?\n/)) {
    if (line === '') continue
    const fields = line.split('\t')
    if (fields.length < 2) continue
    const added = Number(fields[0])
    const deleted = Number(fields[1])
    if (!Number.isFinite(added) || !Number.isFinite(deleted)) continue
    additions += added
    deletions += deleted
  }
  return { additions, deletions }
}

function worktreeName(dir, gitDir, commonDir) {
  if (!gitDir || !commonDir) return undefined
  const resolvedGitDir = path.resolve(dir, gitDir)
  const resolvedCommonDir = path.resolve(dir, commonDir)
  if (resolvedGitDir === resolvedCommonDir) return undefined
  if (path.basename(path.dirname(resolvedGitDir)) !== 'worktrees') return undefined
  return path.basename(resolvedGitDir)
}

async function readNumstat(dir, oid) {
  const hasHead = oid !== undefined && oid !== '(initial)'
  if (hasHead) {
    try {
      return parseNumstat((await git(dir, [...DIFF_ARGS, 'HEAD'])).stdout)
    } catch {
      // Fall back to the two working-tree comparisons below.
    }
  }
  try {
    const [unstaged, staged] = await Promise.all([
      git(dir, DIFF_ARGS),
      git(dir, [...DIFF_ARGS, '--cached']),
    ])
    const first = parseNumstat(unstaged.stdout)
    const second = parseNumstat(staged.stdout)
    return { additions: first.additions + second.additions, deletions: first.deletions + second.deletions }
  } catch {
    return { additions: null, deletions: null }
  }
}

async function readLastCommit(dir) {
  try {
    const out = await git(dir, ['log', '-1', '--format=%h%x00%s'])
    const [hash, subject] = out.stdout.replace(/\r?\n$/, '').split('\0')
    if (hash === undefined || subject === undefined) return undefined
    return { hash, subject: subject.slice(0, 200) }
  } catch {
    return undefined
  }
}

async function readOne(dir) {
  let stat
  try {
    stat = await fs.stat(dir)
  } catch (error) {
    return { path: dir, state: 'error', message: error?.code === 'ENOENT' ? 'Directory not found.' : 'The directory could not be read.' }
  }
  if (!stat.isDirectory()) return { path: dir, state: 'error', message: 'Not a directory.' }
  let rev
  try {
    rev = await git(dir, ['rev-parse', '--show-toplevel', '--git-dir', '--git-common-dir'])
  } catch (error) {
    return failedStatus(dir, error)
  }
  const lines = rev.stdout.split(/\r?\n/)
  const root = lines[0] ?? ''
  const gitDir = lines[1] ?? ''
  const commonDir = lines[2] ?? ''
  let status
  try {
    status = await git(dir, ['status', '--porcelain=v2', '--branch', '--untracked-files=normal'])
  } catch (error) {
    return failedStatus(dir, error)
  }
  const parsed = parsePorcelainV2(status.stdout)
  const [numstat, lastCommit] = await Promise.all([readNumstat(dir, parsed.oid), readLastCommit(dir)])
  return {
    path: dir,
    state: 'repo',
    branch: parsed.branch,
    detached: parsed.detached,
    oid: parsed.oid,
    upstream: parsed.upstream,
    ahead: parsed.ahead,
    behind: parsed.behind,
    modified: parsed.modified,
    untracked: parsed.untracked,
    additions: numstat.additions,
    deletions: numstat.deletions,
    root: root || undefined,
    worktree: worktreeName(dir, gitDir, commonDir),
    lastCommit,
  }
}

/**
 * Read git status for each requested directory.
 * @param body - request body carrying a `paths` array.
 * @returns One status per distinct path, in request order.
 */
export async function readGitStatuses(body) {
  const paths = body?.paths
  if (!Array.isArray(paths)) throw new GitStatusError('git-status/invalid', 'paths must be an array of directory paths.')
  if (paths.length > MAX_PATHS) throw new GitStatusError('git-status/invalid', `At most ${MAX_PATHS} paths are allowed.`)
  const unique = []
  for (const item of paths) {
    if (typeof item !== 'string' || item.length === 0 || item.length > MAX_PATH_LENGTH || item.includes('\0') || !path.isAbsolute(item)) {
      throw new GitStatusError('git-status/invalid', 'Each path must be an absolute directory path.')
    }
    if (!unique.includes(item)) unique.push(item)
  }
  return { statuses: await Promise.all(unique.map(readOne)) }
}
