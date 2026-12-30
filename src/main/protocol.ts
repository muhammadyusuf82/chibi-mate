import { net, protocol } from 'electron'
import { join, normalize, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export const APP_ORIGIN = 'mate://app'

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "connect-src 'self' blob:",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ')

/** Must run before the app is ready. */
export function registerScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'mate', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

/** Serves the built pages and the character files, and nothing else from the disk. */
export function serveApp(rendererDir: string, resourcesDir: string, ownDir: string): void {
  protocol.handle('mate', async request => {
    const { host, pathname } = new URL(request.url)
    if (host !== 'app') return new Response('Not found', { status: 404 })
    const path = decodeURIComponent(pathname)
    const folder = /^\/(character|stickers)\//.exec(path)?.[1]
    const own = /^\/own\/(u-[0-9a-f]{8}\/(?:\d+\.webp|character\.json))$/.exec(path)?.[1]
    const [root, rest] = own ? [ownDir, own] : folder ? [join(resourcesDir, folder), path.slice(folder.length + 2)] : [rendererDir, path.slice(1)]
    const file = normalize(join(root, rest))
    if (!file.startsWith(root + sep)) return new Response('Not found', { status: 404 })
    try {
      const found = await net.fetch(pathToFileURL(file).href)
      const headers = new Headers(found.headers)
      headers.set('Content-Security-Policy', CSP)
      if (own) headers.set('Cache-Control', 'no-store') // the user may redraw it any time
      headers.set('X-Content-Type-Options', 'nosniff')
      return new Response(found.body, { status: found.status, headers })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}
