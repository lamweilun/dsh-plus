import { createServer, request as upstreamRequest } from 'node:http'
import { networkInterfaces } from 'node:os'
import { Transform } from 'node:stream'
import qrcode from 'qrcode-generator'

const REMOTE_CONTROL_PREFIX = '/dsh-plus/api/remote'
const MAX_HEADER_BYTES = 32 * 1024
const MAX_BODY_BYTES = 64 * 1024 * 1024
const MAX_CONCURRENT = 64
const MAX_CONNECTIONS = 128
const CLIENT_HEADERS_TIMEOUT_MS = 30 * 1000
const UPSTREAM_HEADERS_TIMEOUT_MS = 300 * 1000
const REQUEST_TIMEOUT_MS = 300 * 1000
const IDLE_TIMEOUT_MS = 15 * 60 * 1000
const STOP_TIMEOUT_MS = 5000
const MAX_QR_URL_BYTES = 4096

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

/** Error with a stable code and owner-facing message. */
export class RemoteAccessError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'RemoteAccessError'
    this.code = code
    this.status = status
  }
}

function objectValue(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function rawRemote(config) {
  const value = config?.remote
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    const current = value.get()
    return objectValue(current) ? current : {}
  }
  return objectValue(value) ? value : {}
}

/**
 * Read the saved remote access connection.
 * @param config - Saved plugin configuration.
 * @returns Whether remote access should resume, plus the saved address and port.
 */
export function readRemotePreference(config) {
  const raw = rawRemote(config)
  const port = Number.isInteger(raw.port) && raw.port >= 1 && raw.port <= 65535 ? raw.port : 0
  return {
    persist: raw.persist === true,
    enabled: raw.enabled === true,
    address: typeof raw.address === 'string' ? raw.address : '',
    port,
  }
}

function headerValue(headers, name) {
  if (headers === undefined || headers === null) return undefined
  if (typeof headers.get === 'function') {
    const value = headers.get(name)
    return value === null ? undefined : value
  }
  const value = headers[name.toLowerCase()] ?? headers[name]
  return Array.isArray(value) ? value[0] : value
}

function splitAddress(address) {
  return address.includes(':') ? `[${address}]` : address
}

function isTailscale(interfaceName) {
  return /^tailscale/i.test(interfaceName)
}

function usableAddress(address, family) {
  if (family === 'IPv4') {
    if (address.startsWith('127.') || address === '0.0.0.0' || address.startsWith('169.254.')) return false
    return true
  }
  const lower = address.toLowerCase()
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:')) return false
  return true
}

function normalizeFamily(family) {
  if (family === 4 || family === '4' || family === 'IPv4') return 'IPv4'
  if (family === 6 || family === '6' || family === 'IPv6') return 'IPv6'
  return undefined
}

function parsePort(value) {
  if (value === undefined || value === null || value === '') return 0
  const port = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RemoteAccessError('remote/invalid-port', 'The port must be a whole number from 1 to 65535, or blank for an automatic port.', 400)
  }
  return port
}

/**
 * List selectable LAN and Tailscale addresses.
 * @returns Address rows, Tailscale first, then IPv4 before IPv6.
 */
export function listRemoteAddresses() {
  const rows = []
  const seen = new Set()
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.internal === true) continue
      const family = normalizeFamily(entry.family)
      if (family === undefined) continue
      if (!usableAddress(entry.address, family)) continue
      const key = `${family}:${entry.address}`
      if (seen.has(key)) continue
      seen.add(key)
      const kind = isTailscale(name) ? 'tailscale' : 'lan'
      rows.push({
        address: entry.address,
        family,
        interface: name,
        kind,
      })
    }
  }
  rows.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'tailscale' ? -1 : 1
    if (left.family !== right.family) return left.family === 'IPv4' ? -1 : 1
    return left.interface.localeCompare(right.interface) || left.address.localeCompare(right.address)
  })
  return rows
}

function parseTarget(req) {
  const target = new URL(req.url ?? '/', 'http://proxy.invalid')
  return {
    pathname: target.pathname,
    path: `${target.pathname}${target.search}`,
  }
}

function isRemoteControlPath(pathname) {
  return pathname === REMOTE_CONTROL_PREFIX || pathname.startsWith(`${REMOTE_CONTROL_PREFIX}/`)
}

function sameOrigin(value, expected) {
  try {
    return new URL(value).origin === expected
  } catch {
    return false
  }
}

function connectionNames(headers) {
  const value = headerValue(headers, 'connection')
  const names = new Set()
  if (typeof value === 'string') {
    for (const token of value.split(',')) {
      const name = token.trim().toLowerCase()
      if (name.length > 0) names.add(name)
    }
  }
  return names
}

function sendText(res, status, text, close = false) {
  if (res.writableEnded || res.destroyed) return
  res.statusCode = status
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  if (close) res.setHeader('connection', 'close')
  res.end(text)
}

function rawResponseHead(statusCode, statusMessage, rawHeaders, overrides = {}) {
  const lines = [`HTTP/1.1 ${statusCode} ${statusMessage ?? ''}`]
  const upgrading = statusCode === 101
  const namedByConnection = new Set()
  for (let index = 0; index < rawHeaders.length; index += 2) {
    const name = rawHeaders[index]
    const value = rawHeaders[index + 1]
    if (name === undefined || value === undefined || name.toLowerCase() !== 'connection') continue
    for (const token of value.split(',')) {
      const tokenName = token.trim().toLowerCase()
      if (tokenName.length > 0) namedByConnection.add(tokenName)
    }
  }
  for (let index = 0; index < rawHeaders.length; index += 2) {
    const name = rawHeaders[index]
    const value = rawHeaders[index + 1]
    if (name === undefined || value === undefined) continue
    if (!upgrading && (HOP_BY_HOP.has(name.toLowerCase()) || namedByConnection.has(name.toLowerCase()))
      && !Object.hasOwn(overrides, name.toLowerCase())) continue
    lines.push(`${name}: ${value}`)
  }
  for (const [name, value] of Object.entries(overrides)) lines.push(`${name}: ${value}`)
  lines.push('', '')
  return lines.join('\r\n')
}

class RemoteAccess {
  constructor(ctx, featureEnabled = () => true, preference = () => ({ persist: false, enabled: false, address: '', port: 0 })) {
    this.ctx = ctx
    this.featureEnabled = featureEnabled
    this.preference = preference
    this.server = undefined
    this.active = false
    this.current = undefined
    this.port = undefined
    this.authority = undefined
    this.origin = undefined
    this.upstream = undefined
    this.activeRequests = 0
    this.sockets = new Set()
    this.upstreams = new Set()
    this.webApp = undefined
    this.originalAdvertisedUrl = undefined
    this.advertisedOverride = undefined
    this.queue = Promise.resolve()
    this.offAuthorize = ctx.on('webserver/authorize', (request, policy) => this.authorize(request, policy), {
      prepend: true,
      global: true,
    })
  }

  /**
   * Report selected address, origin, and selectable interfaces.
   * @returns Owner-facing remote state.
   */
  status() {
    const saved = this.preference()
    return {
      enabled: this.active,
      address: this.current ?? null,
      port: this.port ?? null,
      url: this.origin ?? null,
      addresses: listRemoteAddresses(),
      persist: saved.persist,
      saved: {
        address: saved.address.length > 0 ? saved.address : null,
        port: saved.port > 0 ? saved.port : null,
      },
    }
  }

  /**
   * Authorize requests to the currently advertised proxy origin.
   * @param request - Web server authorization facts.
   * @param policy - Resolved route policy.
   * @returns Owner authentication for the exact proxy origin, or undefined for other authorities.
   */
  authorize(request, policy) {
    if (!this.featureEnabled() || !this.active || this.authority === undefined || this.origin === undefined) return undefined
    const host = headerValue(request.headers, 'host')
    if (typeof host !== 'string' || host.toLowerCase() !== this.authority.toLowerCase()) return undefined
    if (headerValue(request.headers, 'sec-fetch-site') === 'cross-site') return { kind: 'deny', status: 403 }
    const origin = headerValue(request.headers, 'origin')
    if (origin !== undefined && !sameOrigin(origin, this.origin.replace(/\/$/, ''))) return { kind: 'deny', status: 403 }
    if (policy === 'anonymous') return { kind: 'allow' }
    const connection = this.ctx.get('connection')
    const authentication = connection?.authentication
    if (authentication === undefined) return { kind: 'deny', status: 503 }
    const facts = { ...request, url: request.url?.href }
    const admission = authentication.authenticate(facts)
    return 'rejection' in admission
      ? { kind: 'deny', status: admission.rejection }
      : { kind: 'allow', peer: admission.peer }
  }

  clientAllowed(req) {
    const host = headerValue(req.headers, 'host')
    if (typeof host !== 'string' || host.toLowerCase() !== this.authority.toLowerCase()) return false
    if (headerValue(req.headers, 'sec-fetch-site') === 'cross-site') return false
    const origin = headerValue(req.headers, 'origin')
    return origin === undefined || sameOrigin(origin, this.origin.replace(/\/$/, ''))
  }

  forwardHeaders(req, upgrade) {
    const headers = {}
    const namedByConnection = connectionNames(req.headers)
    for (const [name, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      const lower = name.toLowerCase()
      if (lower === 'host' || lower === 'expect' || lower === 'forwarded' || lower.startsWith('x-forwarded-')) continue
      if (upgrade) {
        if (lower !== 'connection' && lower !== 'upgrade'
          && (HOP_BY_HOP.has(lower) || namedByConnection.has(lower))) continue
      } else if (HOP_BY_HOP.has(lower)) {
        continue
      } else if (namedByConnection.has(lower)) {
        continue
      }
      headers[lower] = value
    }
    headers.host = req.headers.host
    if (upgrade) {
      headers.connection = 'Upgrade'
      headers.upgrade = req.headers.upgrade ?? 'websocket'
    }
    return headers
  }

  async listen(server, address, port) {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        server.off('listening', onListening)
        server.off('error', onError)
        reject(new RemoteAccessError('remote/listen-timeout', 'The remote listener did not start in time.', 500))
      }, 10_000)
      const onListening = () => {
        clearTimeout(timer)
        server.off('error', onError)
        resolve()
      }
      const onError = error => {
        clearTimeout(timer)
        server.off('listening', onListening)
        reject(error)
      }
      server.once('listening', onListening)
      server.once('error', onError)
      server.listen({ host: address, port, exclusive: true })
    })
  }

  createServer() {
    const server = createServer({ maxHeaderSize: MAX_HEADER_BYTES }, (req, res) => {
      void this.handleHttp(req, res).catch(() => {
        sendText(res, 502, 'Bad gateway')
      })
    })
    server.maxConnections = MAX_CONNECTIONS
    server.headersTimeout = CLIENT_HEADERS_TIMEOUT_MS
    server.requestTimeout = REQUEST_TIMEOUT_MS
    server.keepAliveTimeout = 65_000
    server.setTimeout(IDLE_TIMEOUT_MS, socket => { socket.destroy() })
    server.on('connection', socket => {
      this.sockets.add(socket)
      socket.on('error', () => {})
      socket.once('close', () => { this.sockets.delete(socket) })
    })
    server.on('clientError', (_error, socket) => {
      if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n')
    })
    server.on('connect', (_req, socket) => {
      socket.end('HTTP/1.1 405 Method Not Allowed\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n')
    })
    server.on('upgrade', (req, socket, head) => {
      void this.handleUpgrade(req, socket, head).catch(() => { socket.destroy() })
    })
    server.on('error', () => {
      if (this.server === server) void this.stop(false)
    })
    return server
  }

  async handleHttp(req, res) {
    if (!this.featureEnabled() || !this.active) {
      sendText(res, 503, 'Remote access is off', true)
      req.resume()
      return
    }
    const target = parseTarget(req)
    if (isRemoteControlPath(target.pathname)) {
      sendText(res, 403, 'Forbidden')
      req.resume()
      return
    }
    if (!this.clientAllowed(req)) {
      sendText(res, 403, 'Forbidden')
      req.resume()
      return
    }
    if (this.activeRequests >= MAX_CONCURRENT) {
      sendText(res, 503, 'Too many concurrent requests', true)
      req.resume()
      return
    }
    this.activeRequests += 1
    res.once('close', () => { this.activeRequests = Math.max(0, this.activeRequests - 1) })
    const declared = Number(req.headers['content-length'])
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      sendText(res, 413, 'Request body too large', true)
      req.resume()
      return
    }
    const headers = this.forwardHeaders(req, false)
    const upstream = upstreamRequest({
      protocol: this.upstream.protocol,
      hostname: this.upstream.hostname.replace(/^\[|\]$/g, ''),
      port: this.upstream.port,
      method: req.method,
      path: target.path,
      headers,
    })
    this.upstreams.add(upstream)
    let finished = false
    let tooLarge = false
    let headerTimer
    const cleanup = () => {
      finished = true
      clearTimeout(headerTimer)
      this.upstreams.delete(upstream)
    }
    upstream.once('close', cleanup)
    upstream.setTimeout(IDLE_TIMEOUT_MS, () => { upstream.destroy(new Error('upstream idle timeout')) })
    headerTimer = setTimeout(() => { upstream.destroy(new Error('upstream header timeout')) }, UPSTREAM_HEADERS_TIMEOUT_MS)
    upstream.on('response', upRes => {
      clearTimeout(headerTimer)
      if (res.destroyed || res.writableEnded) {
        upRes.destroy()
        return
      }
      res.statusCode = upRes.statusCode ?? 502
      if (upRes.statusMessage !== undefined) res.statusMessage = upRes.statusMessage
      const namedByConnection = connectionNames(upRes.headers)
      for (const [name, value] of Object.entries(upRes.headers)) {
        if (value === undefined || HOP_BY_HOP.has(name.toLowerCase()) || namedByConnection.has(name.toLowerCase())) continue
        res.setHeader(name, value)
      }
      const location = upRes.headers.location
      if (typeof location === 'string') {
        try {
          const destination = new URL(location)
          if (destination.origin === this.upstream.origin) {
            res.setHeader('location', `${this.origin.replace(/\/$/, '')}${destination.pathname}${destination.search}${destination.hash}`)
          }
        } catch {
          // Relative redirects stay relative.
        }
      }
      res.flushHeaders()
      upRes.on('error', () => { res.destroy() })
      res.once('close', () => {
        if (!res.writableEnded) {
          upRes.destroy()
          upstream.destroy()
        }
      })
      upRes.pipe(res)
    })
    upstream.on('error', () => {
      clearTimeout(headerTimer)
      if (tooLarge) return
      if (res.headersSent || finished) {
        if (!res.writableEnded) res.destroy()
        return
      }
      sendText(res, 502, 'Bad gateway')
      req.resume()
    })
    upstream.on('close', () => { clearTimeout(headerTimer) })
    res.once('close', () => {
      if (!res.writableEnded) upstream.destroy()
    })

    let bodyBytes = 0
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        bodyBytes += chunk.length
        if (bodyBytes > MAX_BODY_BYTES) {
          tooLarge = true
          callback(new Error('request body too large'))
          return
        }
        callback(null, chunk)
      },
    })
    limiter.on('error', () => {
      upstream.destroy()
      if (res.headersSent) res.destroy()
      else sendText(res, 413, 'Request body too large', true)
      req.unpipe(limiter)
      req.resume()
    })
    req.on('error', () => { upstream.destroy() })
    req.pipe(limiter).pipe(upstream)
  }

  async handleUpgrade(req, socket, head) {
    if (!this.featureEnabled() || !this.active) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n')
      return
    }
    const target = parseTarget(req)
    if (req.method !== 'GET' || isRemoteControlPath(target.pathname) || !this.clientAllowed(req)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n')
      return
    }
    if (this.activeRequests >= MAX_CONCURRENT) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n')
      return
    }
    this.activeRequests += 1
    socket.on('error', () => {})
    socket.once('close', () => { this.activeRequests = Math.max(0, this.activeRequests - 1) })
    const upstream = upstreamRequest({
      protocol: this.upstream.protocol,
      hostname: this.upstream.hostname.replace(/^\[|\]$/g, ''),
      port: this.upstream.port,
      method: 'GET',
      path: target.path,
      headers: this.forwardHeaders(req, true),
    })
    this.upstreams.add(upstream)
    let headerTimer
    let responded = false
    const cleanup = () => {
      clearTimeout(headerTimer)
      this.upstreams.delete(upstream)
    }
    upstream.once('close', cleanup)
    headerTimer = setTimeout(() => { upstream.destroy(new Error('upstream header timeout')) }, UPSTREAM_HEADERS_TIMEOUT_MS)
    upstream.on('upgrade', (upRes, upSocket, upHead) => {
      clearTimeout(headerTimer)
      responded = true
      if (socket.destroyed) {
        upSocket.destroy()
        return
      }
      upSocket.on('error', () => { socket.destroy() })
      socket.on('error', () => { upSocket.destroy() })
      socket.write(rawResponseHead(upRes.statusCode ?? 101, upRes.statusMessage, upRes.rawHeaders))
      if (upHead.length > 0) socket.write(upHead)
      if (head.length > 0) upSocket.write(head)
      upSocket.setTimeout(IDLE_TIMEOUT_MS, () => { upSocket.destroy(); socket.destroy() })
      upSocket.pipe(socket)
      socket.pipe(upSocket)
      upSocket.once('close', () => { socket.destroy() })
      socket.once('close', () => { upSocket.destroy() })
    })
    upstream.on('response', upRes => {
      clearTimeout(headerTimer)
      responded = true
      if (socket.destroyed) {
        upRes.destroy()
        return
      }
      socket.write(rawResponseHead(upRes.statusCode ?? 502, upRes.statusMessage, upRes.rawHeaders, {
        connection: 'close',
      }))
      upRes.on('error', () => { socket.destroy() })
      socket.once('close', () => { upRes.destroy() })
      upRes.pipe(socket)
    })
    upstream.on('error', () => {
      clearTimeout(headerTimer)
      if (socket.destroyed) return
      if (responded) socket.destroy()
      else socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n')
    })
    socket.once('close', () => { upstream.destroy() })
    upstream.end()
  }

  start(body) {
    return this.enqueue(() => this.startNow(body))
  }

  /**
   * Resume the saved connection when the feature is on and the listener is off.
   */
  resume() {
    return this.enqueue(async () => {
      const saved = this.preference()
      if (!this.featureEnabled() || !saved.persist || !saved.enabled || saved.address.length === 0 || this.active) return this.status()
      return this.startNow({
        address: saved.address,
        ...(saved.port > 0 ? { port: saved.port } : {}),
        confirmLanHttp: true,
      })
    })
  }

  setPersist(body) {
    return this.enqueue(async () => {
      if (!objectValue(body) || typeof body.persist !== 'boolean') {
        throw new RemoteAccessError('remote/invalid', 'persist must be a boolean.')
      }
      if (body.persist) {
        const saved = this.preference()
        await this.savePreference({
          persist: true,
          enabled: this.active,
          address: this.active ? this.current.address : saved.address,
          port: this.active ? this.port : saved.port,
        })
      } else {
        const saved = this.preference()
        await this.savePreference({
          persist: false,
          enabled: false,
          address: this.active ? this.current.address : saved.address,
          port: this.active ? this.port : saved.port,
        })
      }
      return this.status()
    })
  }

  stop(remember = true) {
    return this.enqueue(() => this.stopNow(remember))
  }

  enqueue(operation) {
    const result = this.queue.then(operation, operation)
    this.queue = result.catch(() => {})
    return result
  }

  async startNow(body) {
    if (!this.featureEnabled()) {
      throw new RemoteAccessError('remote/feature-disabled', 'The remote access feature is disabled.', 409)
    }
    if (!objectValue(body)) throw new RemoteAccessError('remote/invalid', 'A JSON object is required.')
    const requestedPort = parsePort(body.port)
    if (this.active) {
      if (this.current?.address === body.address && (requestedPort === 0 || requestedPort === this.port)) return this.status()
      throw new RemoteAccessError('remote/address-change', 'Stop remote access before selecting another address or port.', 409)
    }
    if (typeof body.address !== 'string' || body.address.length === 0) {
      throw new RemoteAccessError('remote/invalid', 'An address is required.')
    }
    const address = listRemoteAddresses().find(entry => entry.address === body.address)
    if (address === undefined) {
      throw new RemoteAccessError('remote/address-unavailable', 'That address is not a current non-loopback interface.', 400)
    }
    if (address.kind !== 'tailscale' && body.confirmLanHttp !== true) {
      throw new RemoteAccessError('remote/lan-confirmation-required', 'Plain LAN HTTP requires explicit full-owner confirmation.', 409)
    }
    const webApp = this.ctx.get('webApp')
    const connection = this.ctx.get('connection')
    if (webApp === undefined || connection?.authentication === undefined) {
      throw new RemoteAccessError('remote/unavailable', 'DSH web advertisement or owner authentication is unavailable.', 503)
    }
    let upstream
    try {
      upstream = new URL(this.ctx.get('webServer').getOrigin())
    } catch {
      throw new RemoteAccessError('remote/unavailable', 'The DSH loopback address is unavailable.', 503)
    }
    if (upstream.protocol !== 'http:') {
      throw new RemoteAccessError('remote/unavailable', 'Remote access requires a plain HTTP loopback Host in v1.', 409)
    }
    let server
    try {
      server = this.createServer()
      await this.listen(server, address.address, requestedPort)
      const info = server.address()
      if (info === null || typeof info === 'string') throw new RemoteAccessError('remote/unavailable', 'The remote listener did not bind.', 500)
      const authority = `${splitAddress(address.address)}:${info.port}`
      const origin = `http://${authority}/`
      this.current = address
      this.port = info.port
      this.upstream = upstream
      this.authority = authority
      this.origin = origin
      this.server = server
      try {
        const original = webApp.getAdvertisedUrl
        if (typeof original !== 'function') throw new Error('missing advertised URL reader')
        const advertised = () => origin
        webApp.getAdvertisedUrl = advertised
        if (webApp.getAdvertisedUrl() !== origin) throw new Error('advertised URL write did not apply')
        this.webApp = webApp
        this.originalAdvertisedUrl = original
        this.advertisedOverride = advertised
      } catch {
        this.server = undefined
        this.port = undefined
        this.authority = undefined
        this.origin = undefined
        throw new RemoteAccessError('remote/unavailable', 'The Host cannot advertise the remote address in this DSH version.', 503)
      }
      this.active = true
      const webServer = this.ctx.get('webServer')
      const admission = this.ctx.bail(webServer, 'webserver/authorize', {
        headers: { host: authority, origin: origin.replace(/\/$/, '') },
        method: 'GET',
        url: new URL(origin),
        transport: 'http',
      }, 'anonymous')
      if (admission?.kind !== 'allow') {
        throw new RemoteAccessError('remote/advertise-failed', 'DSH did not authorize the advertised remote address.', 503)
      }
      const persist = this.preference().persist
      await this.savePreference({
        persist,
        enabled: persist,
        address: address.address,
        port: info.port,
      })
      return this.status()
    } catch (error) {
      this.active = false
      if (this.originalAdvertisedUrl !== undefined) this.restoreAdvertised()
      this.server = undefined
      this.current = undefined
      this.port = undefined
      this.authority = undefined
      this.origin = undefined
      this.upstream = undefined
      if (server !== undefined) {
        server.closeAllConnections?.()
        await new Promise(resolve => {
          server.close(() => resolve())
          setTimeout(resolve, 2000).unref?.()
        })
      }
      if (error instanceof RemoteAccessError) throw error
      if (error?.code === 'EADDRINUSE') {
        throw new RemoteAccessError('remote/port-in-use', 'That port is already in use on the selected address.', 409)
      }
      if (error?.code === 'EACCES') {
        throw new RemoteAccessError('remote/port-forbidden', 'That port cannot be bound. Choose a port from 1024 to 65535.', 400)
      }
      throw new RemoteAccessError('remote/listen-failed', 'The remote listener could not bind to the selected address.', 500)
    }
  }

  async stopNow(remember = true) {
    const server = this.server
    const saved = this.preference()
    const address = this.current?.address ?? saved.address
    const port = this.port ?? saved.port
    this.active = false
    this.restoreAdvertised()
    this.server = undefined
    this.current = undefined
    this.port = undefined
    this.authority = undefined
    this.origin = undefined
    if (server !== undefined) {
      for (const upstream of this.upstreams) upstream.destroy()
      for (const socket of this.sockets) socket.destroy()
      server.closeAllConnections?.()
      await new Promise(resolve => {
        let settled = false
        const done = () => {
          if (settled) return
          settled = true
          resolve()
        }
        server.close(done)
        setTimeout(done, STOP_TIMEOUT_MS).unref?.()
      })
    }
    this.sockets.clear()
    this.upstreams.clear()
    this.activeRequests = 0
    this.upstream = undefined
    if (remember) {
      const persist = this.preference().persist
      await this.savePreference({
        persist,
        enabled: false,
        address,
        port,
      })
    }
  }

  async savePreference(next) {
    const editor = this.ctx.get('configEditor')
    const entry = this.ctx.fiber?.entry
    if (editor === undefined || entry === undefined) return
    try {
      await editor.edit(entry, current => ({
        ...current,
        remote: { ...rawRemote(current), persist: next.persist, enabled: next.enabled, address: next.address, port: next.port },
      }))
    } catch (error) {
      this.ctx.logger?.warn?.('dsh-plus: saving remote access state failed', error)
    }
  }

  restoreAdvertised() {
    if (this.webApp !== undefined && this.originalAdvertisedUrl !== undefined && this.advertisedOverride !== undefined
      && this.webApp.getAdvertisedUrl === this.advertisedOverride) {
      this.webApp.getAdvertisedUrl = this.originalAdvertisedUrl
    }
    this.webApp = undefined
    this.originalAdvertisedUrl = undefined
    this.advertisedOverride = undefined
  }

  qr(body) {
    if (!this.active) throw new RemoteAccessError('remote/off', 'Remote access is off.', 409)
    if (!objectValue(body) || typeof body.url !== 'string') {
      throw new RemoteAccessError('remote/invalid', 'A login URL is required.')
    }
    if (Buffer.byteLength(body.url, 'utf8') > MAX_QR_URL_BYTES) {
      throw new RemoteAccessError('remote/invalid', 'The login URL is too long for a QR code.')
    }
    let target
    try {
      target = new URL(body.url)
    } catch {
      throw new RemoteAccessError('remote/invalid', 'The login URL is invalid.')
    }
    if (target.origin !== this.origin.replace(/\/$/, '')) {
      throw new RemoteAccessError('remote/invalid', 'The login URL does not match the active remote address.')
    }
    try {
      const code = qrcode(0, 'M')
      code.addData(body.url)
      code.make()
      const svg = code.createSvgTag({ cellSize: 4, margin: 4, scalable: true })
      return {
        dataUrl: `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`,
      }
    } catch {
      throw new RemoteAccessError('remote/invalid', 'The login URL cannot be encoded as a QR code.')
    }
  }

  async dispose() {
    await this.stop(false)
    this.offAuthorize?.()
    this.offAuthorize = undefined
  }
}

/**
 * Create the Host remote-access controller.
 * @param ctx - Host context.
 * @param featureEnabled - Whether the Remote access feature is currently enabled.
 * @returns The controller.
 */
export function createRemoteAccess(ctx, featureEnabled = () => true, preference = () => ({ persist: false, enabled: false, address: '', port: 0 })) {
  return new RemoteAccess(ctx, featureEnabled, preference)
}
