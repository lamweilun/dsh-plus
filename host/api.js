import {
  FilesError,
  MAX_INSTRUCTION_BYTES,
  SHIPPED_PROMPT_BUDGET_BYTES,
  createSkill,
  deleteSkill,
  listSkills,
  readInstructions,
  readSkill,
  saveSkill,
  toggleSkill,
  writeInstructions,
} from './files.js'
import { FEATURE_LABELS, FeaturesError, featureEnabled, saveFeatures } from './features.js'
import { GitStatusError, readGitStatuses } from './git.js'
import { MemoryVaultError } from './memory.js'
import { MemorySettingsError, memorySettingsEditor, saveMemorySettings } from './memory-settings.js'
import { RemoteAccessError } from './remote.js'
import { RenameError, renameEditor, renameSessionWithAi, saveFirstPrompt, saveRenamePreference } from './rename.js'
import { RolesError, roleEditor, saveRoles } from './roles.js'

const PREFIX = '/dsh-plus/api'
const DELETE_BODY_LIMIT = 4096
const RENAME_BODY_LIMIT = 4096
const INSTRUCTIONS_BODY_LIMIT = 8 * 1024 * 1024
const ROLE_BODY_LIMIT = 8 * 1024 * 1024
const REMOTE_BODY_LIMIT = 4096
const QR_BODY_LIMIT = 16 * 1024
const FEATURE_BODY_LIMIT = 4096
const GIT_STATUS_BODY_LIMIT = 256 * 1024
const MEMORY_BODY_LIMIT = 4096
const MEMORY_ENTRY_BODY_LIMIT = 512 * 1024
const SKILL_BODY_LIMIT = 2 * 1024 * 1024
const SKILL_DELETE_BODY_LIMIT = 4096

class RouteError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'RouteError'
    this.code = code
    this.status = status
  }
}

function sendJson(res, status, body) {
  if (res.writableEnded || res.destroyed) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(body))
}

function sendFailure(res, status, code, message) {
  sendJson(res, status, { code, message })
}

function methodNotAllowed(res, allow) {
  res.setHeader('allow', allow)
  sendFailure(res, 405, 'method-not-allowed', `Use ${allow}.`)
}

function featureDisabled(res, config, key) {
  if (featureEnabled(config, key)) return false
  sendFailure(res, 403, 'feature-disabled', `The ${FEATURE_LABELS[key]} feature is disabled.`)
  return true
}

function isJson(req) {
  return String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase() === 'application/json'
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'])
    if (Number.isFinite(declared) && declared > limit) {
      req.resume()
      reject(new RouteError('request/too-large', `Request body exceeds ${limit} bytes.`, 413))
      return
    }
    let size = 0
    const chunks = []
    const fail = error => {
      req.removeListener('data', onData)
      req.removeListener('end', onEnd)
      req.removeListener('error', onError)
      req.resume()
      reject(error)
    }
    const onData = chunk => {
      size += chunk.length
      if (size > limit) {
        fail(new RouteError('request/too-large', `Request body exceeds ${limit} bytes.`, 413))
        return
      }
      chunks.push(chunk)
    }
    const onEnd = () => {
      req.removeListener('data', onData)
      req.removeListener('error', onError)
      let value
      try {
        value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        reject(new RouteError('request/invalid-json', 'Request body must be valid JSON.'))
        return
      }
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        reject(new RouteError('request/invalid-json', 'Request body must be a JSON object.'))
        return
      }
      resolve(value)
    }
    const onError = () => {
      req.removeListener('data', onData)
      req.removeListener('end', onEnd)
      reject(new RouteError('request/aborted', 'Request body was interrupted.', 400))
    }
    req.on('data', onData)
    req.on('end', onEnd)
    req.on('error', onError)
  })
}

function deleteFailure(error) {
  switch (error?.name) {
    case 'WorkspaceUnknownSessionError':
      return new RouteError('session/unknown', 'Session not found. It may already have been deleted.', 404)
    case 'WorkspaceSessionDeleteOriginError':
      return new RouteError('session/subagent-root', 'A subagent session cannot be deleted while its parent exists. Delete the parent session instead.', 409)
    case 'WorkspaceSessionDeleteUnsupportedError':
      return new RouteError('session/delete-unsupported', 'Session storage does not support deletion.', 409)
    case 'WorkspaceSessionReleaseTimeoutError':
      return new RouteError('session/delete-timeout', 'The session did not release its running work in time. Stop it and try again.', 409)
    case 'SessionAlreadyOwnedError':
      return new RouteError('session/in-use', 'Another process is using this session. Close it and try again.', 409)
    case 'WorkspaceSessionDeleteFailedError':
      return new RouteError('session/delete-failed', 'The session could not be deleted.', 500)
    default:
      return undefined
  }
}

function lifecycleDisposer(ctx, sessionId) {
  const label = `agentLoop.lifecycle(${sessionId})`
  const runtimes = ctx.registry?.entries?.()
  if (runtimes === undefined) return undefined
  for (const [, runtime] of runtimes) {
    for (const fiber of runtime.fibers) {
      for (const dispose of fiber?._disposables ?? []) {
        for (const symbol of Object.getOwnPropertySymbols(dispose)) {
          if (dispose[symbol]?.label === label) return dispose
        }
      }
    }
  }
  return undefined
}

/**
 * Close a session's open Agent so DSH's delete can take its write lock.
 * DSH keeps opened sessions' agents on the SessionController fiber without a
 * public close method, so this releases that one lifecycle effect.
 * @param ctx - Host context.
 * @param sessionId - Session whose Agent holds the write lock.
 * @returns Whether the Agent was closed.
 */
async function releaseLiveSessionAgent(ctx, sessionId) {
  if (ctx.get('agents')?.get(sessionId) === undefined) return false
  const dispose = lifecycleDisposer(ctx, sessionId)
  if (dispose === undefined) {
    ctx.logger?.warn?.(`dsh-plus: open session ${sessionId} has no releasable lifecycle effect`)
    return false
  }
  try {
    await dispose()
  } catch (error) {
    ctx.logger?.warn?.('dsh-plus: closing an open session before deletion failed', error)
  }
  return ctx.get('agents')?.get(sessionId) === undefined
}

/**
 * Build the owner-only Host request handler.
 * @param ctx - Host context.
 * @param config - Saved plugin configuration.
 * @returns The web handler.
 */
export function createApiHandler(ctx, config, remoteAccess, memoryVault) {
  return async function handler(req, res, peer) {
    if (peer?.principal?.kind !== 'owner') {
      sendFailure(res, 403, 'forbidden', 'Owner access is required.')
      return
    }
    const url = new URL(String(req.url), 'http://localhost')
    const pathname = url.pathname
    if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) {
      sendFailure(res, 404, 'not-found', 'Unknown dsh-plus route.')
      return
    }
    try {
      if (pathname === `${PREFIX}/features`) {
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, FEATURE_BODY_LIMIT)
          const features = await saveFeatures(ctx, config, body)
          sendJson(res, 200, { features })
          return
        }
        return methodNotAllowed(res, 'POST')
      }
      if (pathname === `${PREFIX}/git-status`) {
        if (featureDisabled(res, config, 'gitStatus')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, GIT_STATUS_BODY_LIMIT)
        sendJson(res, 200, await readGitStatuses(body))
        return
      }
      if (pathname === `${PREFIX}/session/delete`) {
        if (featureDisabled(res, config, 'sessionDelete')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, DELETE_BODY_LIMIT)
        if (typeof body.sessionId !== 'string' || body.sessionId.length === 0 || body.sessionId.length > 256) {
          return sendFailure(res, 400, 'request/invalid', 'sessionId must be a nonempty string.')
        }
        const registry = ctx.get('workspaceRegistry')
        if (registry === undefined) return sendFailure(res, 503, 'service/unavailable', 'The workspace registry is unavailable.')
        let deleted
        for (let attempt = 0; ; attempt += 1) {
          try {
            deleted = await registry.deleteSession(body.sessionId)
            break
          } catch (error) {
            if (attempt < 32
              && error?.name === 'SessionAlreadyOwnedError'
              && typeof error.sessionId === 'string'
              && await releaseLiveSessionAgent(ctx, error.sessionId)) {
              continue
            }
            const failure = deleteFailure(error)
            if (failure !== undefined) return sendFailure(res, failure.status, failure.code, failure.message)
            return sendFailure(res, 500, 'session/delete-failed', 'The session could not be deleted.')
          }
        }
        sendJson(res, 200, { deleted })
        return
      }
      if (pathname === `${PREFIX}/session/ai-rename`) {
        if (featureDisabled(res, config, 'aiRename')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, RENAME_BODY_LIMIT)
        if (typeof body.sessionId !== 'string' || body.sessionId.length === 0 || body.sessionId.length > 256) {
          return sendFailure(res, 400, 'request/invalid', 'sessionId must be a nonempty string.')
        }
        sendJson(res, 200, await renameSessionWithAi(ctx, config, body.sessionId))
        return
      }
      if (pathname === `${PREFIX}/ai-rename`) {
        if (featureDisabled(res, config, 'aiRename')) return
        if (req.method === 'GET') {
          sendJson(res, 200, await renameEditor(ctx, config, url.searchParams))
          return
        }
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, RENAME_BODY_LIMIT)
          sendJson(res, 200, await saveRenamePreference(ctx, config, body))
          return
        }
        return methodNotAllowed(res, 'GET, POST')
      }
      if (pathname === `${PREFIX}/ai-rename/first-prompt`) {
        if (featureDisabled(res, config, 'aiRename')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, RENAME_BODY_LIMIT)
        sendJson(res, 200, await saveFirstPrompt(ctx, config, body))
        return
      }
      if (pathname === `${PREFIX}/instructions`) {
        if (featureDisabled(res, config, 'globalBehaviour')) return
        if (req.method === 'GET') {
          const state = await readInstructions()
          sendJson(res, 200, {
            ...state,
            limits: { sourceBytes: MAX_INSTRUCTION_BYTES, promptBytes: SHIPPED_PROMPT_BUDGET_BYTES },
          })
          return
        }
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, INSTRUCTIONS_BODY_LIMIT)
          if (typeof body.content !== 'string' || (body.digest !== null && typeof body.digest !== 'string')) {
            return sendFailure(res, 400, 'instructions/invalid', 'content and digest are required.')
          }
          const state = await writeInstructions(body.content, body.digest)
          sendJson(res, 200, state)
          return
        }
        return methodNotAllowed(res, 'GET, POST')
      }
      if (pathname === `${PREFIX}/skills`) {
        if (featureDisabled(res, config, 'skillCatalog')) return
        if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
        sendJson(res, 200, await listSkills(ctx))
        return
      }
      if (pathname === `${PREFIX}/skill`) {
        if (featureDisabled(res, config, 'skillCatalog')) return
        if (req.method === 'GET') {
          sendJson(res, 200, await readSkill(ctx, {
            root: url.searchParams.get('root'),
            key: url.searchParams.get('key'),
          }))
          return
        }
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, SKILL_BODY_LIMIT)
          if (body.key !== undefined) {
            if (body.name !== undefined || body.description !== undefined || body.body !== undefined) {
              return sendFailure(res, 400, 'skill/invalid', 'Saving a skill takes a folder, key, content, and digest.')
            }
            sendJson(res, 200, { skill: await saveSkill(ctx, body) })
            return
          }
          if (body.content !== undefined || body.digest !== undefined) {
            return sendFailure(res, 400, 'skill/invalid', 'Creating a skill takes a name, description, and body.')
          }
          sendJson(res, 200, { skill: await createSkill(ctx, body) })
          return
        }
        return methodNotAllowed(res, 'GET, POST')
      }
      if (pathname === `${PREFIX}/skill/toggle`) {
        if (featureDisabled(res, config, 'skillCatalog')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, SKILL_DELETE_BODY_LIMIT)
        sendJson(res, 200, { skill: await toggleSkill(ctx, body) })
        return
      }
      if (pathname === `${PREFIX}/skill/delete`) {
        if (featureDisabled(res, config, 'skillCatalog')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, SKILL_DELETE_BODY_LIMIT)
        sendJson(res, 200, await deleteSkill(ctx, body))
        return
      }
      if (pathname === `${PREFIX}/subagent-roles`) {
        if (featureDisabled(res, config, 'subagentRoles')) return
        if (req.method === 'GET') {
          sendJson(res, 200, await roleEditor(ctx, config, url.searchParams))
          return
        }
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, ROLE_BODY_LIMIT)
          const result = await saveRoles(ctx, config, body)
          sendJson(res, 200, result)
          return
        }
        return methodNotAllowed(res, 'GET, POST')
      }
      if (pathname === `${PREFIX}/memory`) {
        if (featureDisabled(res, config, 'memoryVault')) return
        if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
        if (memoryVault === undefined) return sendFailure(res, 503, 'memory/unavailable', 'The memory vault is unavailable.')
        sendJson(res, 200, memoryVault.state())
        return
      }
      if (pathname === `${PREFIX}/memory/settings`) {
        if (featureDisabled(res, config, 'memoryVault')) return
        if (req.method === 'GET') {
          sendJson(res, 200, await memorySettingsEditor(ctx, config, url.searchParams))
          return
        }
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, MEMORY_BODY_LIMIT)
          sendJson(res, 200, await saveMemorySettings(ctx, config, body))
          return
        }
        return methodNotAllowed(res, 'GET, POST')
      }
      if (pathname === `${PREFIX}/memory/clear`) {
        if (featureDisabled(res, config, 'memoryVault')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (memoryVault === undefined) return sendFailure(res, 503, 'memory/unavailable', 'The memory vault is unavailable.')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, MEMORY_BODY_LIMIT)
        if (body.confirm !== true) return sendFailure(res, 400, 'memory/invalid', 'confirm must be true.')
        sendJson(res, 200, memoryVault.clear())
        return
      }
      if (pathname === `${PREFIX}/memory/entry`) {
        if (featureDisabled(res, config, 'memoryVault')) return
        if (memoryVault === undefined) return sendFailure(res, 503, 'memory/unavailable', 'The memory vault is unavailable.')
        if (req.method === 'GET') {
          sendJson(res, 200, { entry: memoryVault.getEntry(url.searchParams.get('id')) })
          return
        }
        if (req.method === 'POST') {
          if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
          const body = await readJson(req, MEMORY_ENTRY_BODY_LIMIT)
          const saved = memoryVault.updateEntry(body)
          sendJson(res, 200, { entry: memoryVault.getEntry(saved.id) })
          return
        }
        return methodNotAllowed(res, 'GET, POST')
      }
      if (pathname === `${PREFIX}/memory/delete`) {
        if (featureDisabled(res, config, 'memoryVault')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (memoryVault === undefined) return sendFailure(res, 503, 'memory/unavailable', 'The memory vault is unavailable.')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, MEMORY_BODY_LIMIT)
        memoryVault.deleteEntry(body.id)
        sendJson(res, 200, memoryVault.state())
        return
      }
      if (pathname === `${PREFIX}/remote/status`) {
        if (featureDisabled(res, config, 'remoteAccess')) return
        if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
        if (remoteAccess === undefined) return sendFailure(res, 503, 'remote/unavailable', 'Remote access is unavailable.')
        sendJson(res, 200, remoteAccess.status())
        return
      }
      if (pathname === `${PREFIX}/remote/start`) {
        if (featureDisabled(res, config, 'remoteAccess')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (remoteAccess === undefined) return sendFailure(res, 503, 'remote/unavailable', 'Remote access is unavailable.')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, REMOTE_BODY_LIMIT)
        sendJson(res, 200, await remoteAccess.start(body))
        return
      }
      if (pathname === `${PREFIX}/remote/stop`) {
        if (featureDisabled(res, config, 'remoteAccess')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        if (remoteAccess === undefined) return sendFailure(res, 503, 'remote/unavailable', 'Remote access is unavailable.')
        await readJson(req, REMOTE_BODY_LIMIT)
        await remoteAccess.stop()
        sendJson(res, 200, remoteAccess.status())
        return
      }
      if (pathname === `${PREFIX}/remote/persist`) {
        if (featureDisabled(res, config, 'remoteAccess')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (remoteAccess === undefined) return sendFailure(res, 503, 'remote/unavailable', 'Remote access is unavailable.')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, REMOTE_BODY_LIMIT)
        sendJson(res, 200, await remoteAccess.setPersist(body))
        return
      }
      if (pathname === `${PREFIX}/remote/qr`) {
        if (featureDisabled(res, config, 'remoteAccess')) return
        if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
        if (remoteAccess === undefined) return sendFailure(res, 503, 'remote/unavailable', 'Remote access is unavailable.')
        if (!isJson(req)) return sendFailure(res, 415, 'request/content-type', 'Use application/json.')
        const body = await readJson(req, QR_BODY_LIMIT)
        sendJson(res, 200, remoteAccess.qr(body))
        return
      }
      return sendFailure(res, 404, 'not-found', 'Unknown dsh-plus route.')
    } catch (error) {
      if (error instanceof FilesError || error instanceof RouteError || error instanceof RolesError || error instanceof RemoteAccessError || error instanceof FeaturesError || error instanceof GitStatusError || error instanceof MemoryVaultError || error instanceof MemorySettingsError || error instanceof RenameError) {
        sendFailure(res, error.status, error.code, error.message)
        return
      }
      ctx.logger?.warn?.('dsh-plus: request failed', error)
      sendFailure(res, 500, 'internal', 'The dsh-plus request failed.')
    }
  }
}
