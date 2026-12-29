import z from '@deepseek-ai/schemastery'
import { createApiHandler } from './api.js'
import { createRemoteAccess } from './remote.js'
import { registerRoleTool } from './roles.js'

export const inject = ['webServer', 'connection', 'connection:authentication']
export const Config = z.object({
  roles: z.array(z.any()).default([]).volatile(),
})

/**
 * Mount the owner-only dsh-plus API on the Host web server.
 * @param ctx - Host context with the web server.
 * @param config - Saved plugin configuration.
 */
export function apply(ctx, config) {
  const saved = config ?? {}
  const remoteAccess = createRemoteAccess(ctx)
  const roleTools = registerRoleTool(ctx, saved)
  const handler = createApiHandler(ctx, saved, remoteAccess, () => roleTools.refresh())
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/dsh-plus/api',
    auth: 'required',
    handler,
  }), 'dsh-plus: owner API')
  ctx.effect(() => () => remoteAccess.dispose(), 'dsh-plus: remote access')
}
