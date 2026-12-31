import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { access, chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { GitStatusError, parseNumstat, parsePorcelainV2, readGitStatuses } from '../host/git.js'

async function createRepo(root) {
  const repo = path.join(root, 'repo')
  execFileSync('git', ['init', '-b', 'main', repo], { stdio: 'ignore' })
  execFileSync('git', ['-C', repo, 'config', 'user.email', 'test@example.com'], { stdio: 'ignore' })
  execFileSync('git', ['-C', repo, 'config', 'user.name', 'Test'], { stdio: 'ignore' })
  await writeFile(path.join(repo, 'app.js'), 'a\n')
  execFileSync('git', ['-C', repo, 'add', 'app.js'], { stdio: 'ignore' })
  execFileSync('git', ['-C', repo, 'commit', '-m', 'initial'], { stdio: 'ignore' })
  return repo
}

test('parsePorcelainV2 reads branch, upstream, ahead/behind, modified, and untracked counts', () => {
  const parsed = parsePorcelainV2([
    '# branch.oid 0123456789abcdef0123456789abcdef01234567',
    '# branch.head feature/demo',
    '# branch.upstream origin/feature/demo',
    '# branch.ab +2 -1',
    '1 .M N... 100644 100644 100644 abcdef abcdef src/app.js',
    '2 R. N... 100644 100644 100644 abcdef abcdef R100 old.js\tnew.js',
    'u UU N... 100644 100644 100644 100644 abcdef abcdef conflict.js',
    '? notes.txt',
  ].join('\n'))
  assert.equal(parsed.branch, 'feature/demo')
  assert.equal(parsed.detached, false)
  assert.equal(parsed.upstream, 'origin/feature/demo')
  assert.equal(parsed.ahead, 2)
  assert.equal(parsed.behind, 1)
  assert.equal(parsed.modified, 3)
  assert.equal(parsed.untracked, 1)
})

test('parseNumstat sums text lines and ignores binary entries', () => {
  assert.deepEqual(parseNumstat('3\t1\tsrc/app.js\n-\t-\timage.png\n2\t0\tREADME.md\n'), { additions: 5, deletions: 1 })
})

test('readGitStatuses reports repository changes and non-repository folders', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'dsh-plus-git-'))
  try {
    const repo = await createRepo(root)
    await writeFile(path.join(repo, 'app.js'), 'a\nb\n')
    await writeFile(path.join(repo, 'notes.txt'), 'draft\n')
    const plain = path.join(root, 'plain')
    await mkdir(plain)
    const { statuses } = await readGitStatuses({ paths: [repo, plain] })
    assert.equal(statuses[0].state, 'repo')
    assert.equal(statuses[0].branch, 'main')
    assert.equal(statuses[0].modified, 1)
    assert.equal(statuses[0].untracked, 1)
    assert.equal(statuses[0].additions, 1)
    assert.equal(statuses[0].deletions, 0)
    assert.equal(statuses[1].state, 'not-repo')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('readGitStatuses does not run a repository fsmonitor command', { skip: process.platform === 'win32' }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'dsh-plus-git-fsmonitor-'))
  try {
    const repo = await createRepo(root)
    const marker = path.join(root, 'fsmonitor-ran')
    const monitor = path.join(root, 'fsmonitor.sh')
    await writeFile(monitor, `#!/bin/sh\ntouch '${marker}'\n`)
    await chmod(monitor, 0o755)
    execFileSync('git', ['-C', repo, 'config', 'core.fsmonitor', monitor], { stdio: 'ignore' })
    await readGitStatuses({ paths: [repo] })
    await assert.rejects(() => access(marker))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('readGitStatuses refuses relative paths', async () => {
  await assert.rejects(() => readGitStatuses({ paths: ['relative/folder'] }), GitStatusError)
})