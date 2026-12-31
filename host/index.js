import z from '@deepseek-ai/schemastery'
import { createApiHandler } from './api.js'
import { FEATURE_DEFAULTS, featureEnabled } from './features.js'
import { createRemoteAccess, readRemotePreference } from './remote.js'
import { registerDiagramGuidance } from './diagrams.js'
import { registerMemoryVault } from './memory.js'
import { registerAutoRename } from './rename.js'
import { registerRoleTool } from './roles.js'

export const inject = ['webServer', 'connection', 'connection:authentication']
export const Config = z.object({
  roles: z.array(z.any()).default([]).volatile(),
  aiRename: z.object({
    provider: z.string().default(''),
    model: z.string().default(''),
    reasoningEffort: z.string().default(''),
    firstPrompt: z.boolean().default(false),
  }).default({}).volatile(),
  memory: z.object({
    autoSaveIdle: z.boolean().default(true),
    autoSaveCompaction: z.boolean().default(true),
    autoReadFirstMessage: z.boolean().default(true),
    idleMinutes: z.natural().min(1).max(60).default(5),
    provider: z.string().default(''),
    model: z.string().default(''),
    reasoningEffort: z.string().default(''),
  }).default({}).volatile(),
  remote: z.object({
    persist: z.boolean().default(false),
    enabled: z.boolean().default(false),
    address: z.string().default(''),
    port: z.natural().min(0).max(65535).default(0),
  }).default({}).volatile(),
  features: z.object(Object.fromEntries(
    Object.entries(FEATURE_DEFAULTS).map(([key, value]) => [key, z.boolean().default(value)]),
  )).default({}).volatile(),
})

/**
 * Mount the owner-only dsh-plus API on the Host web server.
 * @param ctx - Host context with the web server.
 * @param config - Saved plugin configuration.
 */
export function apply(ctx, config) {
  const saved = config ?? {}
  const remoteAccess = createRemoteAccess(
    ctx,
    () => featureEnabled(saved, 'remoteAccess'),
    () => readRemotePreference(saved),
  )
  const roleTools = registerRoleTool(ctx, saved)
  registerDiagramGuidance(ctx, saved)
  const memoryVault = registerMemoryVault(ctx, saved)
  registerAutoRename(ctx, saved)
  let roleToolEnabled = featureEnabled(saved, 'subagentRoles')
  ctx.effect(() => ctx.on('loader/volatile-update', paths => {
    const featuresChanged = paths.some(path => path[0] === 'features')
    const memoryChanged = paths.some(path => path[0] === 'memory')
    const rolesChanged = paths.some(path => path[0] === 'roles')
    if (!featuresChanged && !memoryChanged && !rolesChanged) return
    const nextRoleToolEnabled = featureEnabled(saved, 'subagentRoles')
    if (rolesChanged || nextRoleToolEnabled !== roleToolEnabled) {
      roleToolEnabled = nextRoleToolEnabled
      try {
        roleTools.refresh()
      } catch (error) {
        ctx.logger?.warn?.('dsh-plus: role tool refresh failed', error)
      }
    }
    if (featuresChanged && !featureEnabled(saved, 'remoteAccess')) {
      void remoteAccess.stop(false).catch(error => {
        ctx.logger?.warn?.('dsh-plus: stopping remote access after disabling failed', error)
      })
    } else if (featuresChanged && featureEnabled(saved, 'remoteAccess')) {
      void remoteAccess.resume().catch(error => {
        ctx.logger?.warn?.('dsh-plus: resuming remote access failed', error)
      })
    }
    if (featuresChanged || memoryChanged) {
      try {
        memoryVault.refresh()
      } catch (error) {
        ctx.logger?.warn?.('dsh-plus: memory vault refresh failed', error)
      }
    }
  }), 'dsh-plus: feature reconciliation')
  const handler = createApiHandler(ctx, saved, remoteAccess, memoryVault)
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/dsh-plus/api',
    auth: 'required',
    handler,
  }), 'dsh-plus: owner API')
  ctx.effect(() => () => remoteAccess.dispose(), 'dsh-plus: remote access')
  ctx.effect(() => {
    void remoteAccess.resume().catch(error => {
      ctx.logger?.warn?.('dsh-plus: resuming remote access failed', error)
    })
  }, 'dsh-plus: remote access resume')
}
