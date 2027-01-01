import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  FilesError,
  createSkill,
  deleteSkill,
  listSkills,
  readSkill,
  saveSkill,
  toggleSkill,
} from '../host/files.js'

function skillText(name, description, body = 'Body') {
  return `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`
}

async function withHomes(run) {
  const root = await mkdtemp(path.join(tmpdir(), 'dsh-plus-skills-'))
  const previous = {
    DSH_HOME: process.env.DSH_HOME,
    DSH_AGENTS_HOME: process.env.DSH_AGENTS_HOME,
    DSH_BUNDLED_SKILL_DIR: process.env.DSH_BUNDLED_SKILL_DIR,
  }
  process.env.DSH_HOME = path.join(root, '.dsh')
  process.env.DSH_AGENTS_HOME = path.join(root, '.agents')
  delete process.env.DSH_BUNDLED_SKILL_DIR
  try {
    await run({
      root,
      userRoot: path.join(root, '.dsh', 'skills'),
      agentsRoot: path.join(root, '.agents', 'skills'),
    })
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(root, { recursive: true, force: true })
  }
}

function fakeCtx({ configs = [], workspaceDirs = [], sessionCwds = [] } = {}) {
  const environments = new Map(workspaceDirs.map((dir, index) => [
    `env-${index}`,
    { resources: [{ kind: 'dir', path: dir }] },
  ]))
  const fibers = configs.map(config => ({
    uid: 1,
    entry: {
      options: {
        name: '@deepseek-ai/dsh-skill-filesystem',
        config: { customSkillDirs: [{ __jsExpr: 'unresolved' }] },
      },
    },
    effectiveConfig: config,
  }))
  return {
    registry: {
      entries: () => new Map(fibers.length === 0 ? [] : [['skill-filesystem', { fibers }]]),
    },
    get(name) {
      if (name === 'workspaceRegistry' && workspaceDirs.length > 0) {
        return {
          list: () => workspaceDirs.map((_, index) => ({ defaultEnvironmentId: `env-${index}` })),
          environments: { get: id => environments.get(id) },
        }
      }
      if (name === 'sessionQuery' && sessionCwds.length > 0) {
        return { listSessions: async () => sessionCwds.map(cwd => ({ header: { cwd } })) }
      }
      return undefined
    },
  }
}

test('listSkills scans DSH roots and toggle updates invocation frontmatter', async () => {
  await withHomes(async ({ root, userRoot, agentsRoot }) => {
    await mkdir(path.join(userRoot, 'commit'), { recursive: true })
    await mkdir(agentsRoot, { recursive: true })
    const userFile = path.join(userRoot, 'commit', 'SKILL.md')
    await writeFile(userFile, skillText('commit', 'Commit changes'))
    await writeFile(path.join(agentsRoot, 'explain.md'), skillText('explain', 'Explain code'))
    const ctx = fakeCtx()
    const canonicalUser = await realpath(userRoot)
    const canonicalAgents = await realpath(agentsRoot)

    const listed = await listSkills(ctx)
    assert.equal(listed.roots.length, 2)
    assert.deepEqual(listed.skills.map(skill => [skill.name, skill.root, skill.disabled]), [
      ['commit', canonicalUser, false],
      ['explain', canonicalAgents, false],
    ])

    const disabled = await toggleSkill(ctx, { root: canonicalUser, key: 'commit', disabled: true })
    assert.equal(disabled.disabled, true)
    assert.equal(disabled.modelInvocable, false)
    assert.equal(disabled.userInvocable, false)
    const disabledContent = await readFile(userFile, 'utf8')
    assert.match(disabledContent, /disable-model-invocation: true/)
    assert.match(disabledContent, /user-invocable: false/)

    const afterDisable = await listSkills(ctx)
    assert.equal(afterDisable.skills.find(skill => skill.name === 'commit').disabled, true)

    const enabled = await toggleSkill(ctx, { root: canonicalUser, key: 'commit', disabled: false })
    assert.equal(enabled.disabled, false)
    assert.equal(enabled.modelInvocable, true)
    assert.equal(enabled.userInvocable, true)
    const enabledContent = await readFile(userFile, 'utf8')
    assert.doesNotMatch(enabledContent, /disable-model-invocation/)
    assert.doesNotMatch(enabledContent, /user-invocable/)

    const loaded = await readSkill(ctx, { root: canonicalAgents, key: 'explain.md' })
    assert.equal(loaded.root, canonicalAgents)
    const saved = await saveSkill(ctx, {
      root: canonicalAgents,
      key: 'explain.md',
      content: `${loaded.content}More\n`,
      digest: loaded.digest,
    })
    assert.equal(saved.root, canonicalAgents)
    assert.deepEqual(
      await deleteSkill(ctx, { root: canonicalAgents, key: 'explain.md', digest: saved.digest }),
      { removed: true, directoryKept: false },
    )
    await assert.rejects(
      () => toggleSkill(ctx, { root: path.join(root, 'not-a-root'), key: 'commit', disabled: true }),
      error => error instanceof FilesError && error.code === 'skill/root',
    )
  })
})

test('custom skill roots come from active fiber config without path inference', async () => {
  await withHomes(async ({ root }) => {
    const parent = path.join(root, 'custom')
    const customRoot = path.join(parent, 'skills')
    await mkdir(customRoot, { recursive: true })
    await writeFile(path.join(customRoot, 'SKILL.md'), skillText('flat-skill', 'Flat skill'))
    await writeFile(path.join(parent, 'outside.md'), skillText('outside', 'Outside skill'))
    const ctx = fakeCtx({
      configs: [{ customSkillDirs: [customRoot], includeDefaultRoots: false }],
    })

    const listed = await listSkills(ctx)
    assert.deepEqual(listed.roots.map(rootView => rootView.path), [await realpath(customRoot)])
    assert.deepEqual(listed.skills.map(skill => skill.name), ['flat-skill'])
  })
})

test('symlinked custom roots are deduplicated by real path', { skip: process.platform === 'win32' }, async () => {
  await withHomes(async ({ root }) => {
    const realRoot = path.join(root, 'real-skills')
    await mkdir(path.join(realRoot, 'demo'), { recursive: true })
    await writeFile(path.join(realRoot, 'demo', 'SKILL.md'), skillText('demo', 'Demo'))
    const linkRoot = path.join(root, 'link-skills')
    await symlink(realRoot, linkRoot, 'dir')
    const ctx = fakeCtx({
      configs: [{ customSkillDirs: [linkRoot, realRoot], includeDefaultRoots: false }],
    })

    const listed = await listSkills(ctx)
    assert.deepEqual(listed.roots.map(rootView => rootView.path), [await realpath(realRoot)])
    assert.equal(listed.skills.length, 1)
  })
})

test('project roots include persisted cold session cwds and walk to .git', async () => {
  await withHomes(async ({ root }) => {
    const repoA = path.join(root, 'repo-a')
    const repoB = path.join(root, 'repo-b')
    await mkdir(path.join(repoA, '.git'), { recursive: true })
    await mkdir(path.join(repoA, '.dsh', 'skills', 'alpha'), { recursive: true })
    await writeFile(path.join(repoA, '.dsh', 'skills', 'alpha', 'SKILL.md'), skillText('alpha', 'Alpha'))
    await mkdir(path.join(repoB, '.git'), { recursive: true })
    await mkdir(path.join(repoB, '.agents', 'skills'), { recursive: true })
    await writeFile(path.join(repoB, '.agents', 'skills', 'beta.md'), skillText('beta', 'Beta'))
    const ctx = fakeCtx({
      configs: [{}],
      workspaceDirs: [repoA],
      sessionCwds: [path.join(repoB, 'missing', 'nested')],
    })

    const listed = await listSkills(ctx)
    assert.deepEqual(listed.skills.map(skill => skill.name), ['alpha', 'beta'])
    assert.equal(
      listed.skills.find(skill => skill.name === 'beta').root,
      await realpath(path.join(repoB, '.agents', 'skills')),
    )
  })
})

test('createSkill refuses a duplicate name hidden by the size limit', async () => {
  await withHomes(async ({ userRoot }) => {
    await mkdir(path.join(userRoot, 'big'), { recursive: true })
    await writeFile(path.join(userRoot, 'big', 'SKILL.md'), `${skillText('foo', 'Big')}${'x'.repeat(300 * 1024)}`)
    const ctx = fakeCtx()
    const listed = await listSkills(ctx)
    assert.equal(listed.skills.some(skill => skill.name === 'foo'), false)
    await assert.rejects(
      () => createSkill(ctx, { name: 'foo', description: 'Duplicate', body: 'Body' }),
      error => error instanceof FilesError && error.code === 'skill/exists',
    )
  })
})

test('read-only skills are listed but toggling is refused', {
  skip: process.platform === 'win32' || (typeof process.getuid === 'function' && process.getuid() === 0),
}, async () => {
  await withHomes(async ({ root }) => {
    const customRoot = path.join(root, 'locked-skills')
    const skillDir = path.join(customRoot, 'locked')
    await mkdir(skillDir, { recursive: true })
    await writeFile(path.join(skillDir, 'SKILL.md'), [
      '---',
      'name: locked',
      'description: Locked',
      'disable-model-invocation: true',
      'user-invocable: false',
      '---',
      '',
      'Body',
      '',
    ].join('\n'))
    await chmod(skillDir, 0o555)
    try {
      const ctx = fakeCtx({
        configs: [{ customSkillDirs: [customRoot], includeDefaultRoots: false }],
      })
      const listed = await listSkills(ctx)
      assert.equal(listed.skills.length, 1)
      assert.equal(listed.skills[0].disabled, true)
      assert.equal(listed.skills[0].readOnly, true)
      await assert.rejects(
        () => toggleSkill(ctx, { root: listed.skills[0].root, key: 'locked', disabled: true }),
        error => error instanceof FilesError && error.code === 'skill/read-only',
      )
    } finally {
      await chmod(skillDir, 0o755)
    }
  })
})
