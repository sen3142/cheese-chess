import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachRooms } from './rooms.ts'
import { roomPath } from '../src/protocol.ts'

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.zip': 'application/zip',
}
export function gameServer() {
  const dist = fileURLToPath(new URL('../dist-web/', import.meta.url))
  if (!existsSync(resolve(dist, 'index.html')))
    throw new Error('Run npm run build:web to build the website first.')
  const files = new Map<string, Buffer>()
  for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !types[extname(file.name)]) continue
    const path = resolve(file.parentPath, file.name)
    files.set('/' + path.slice(dist.length).split(sep).join('/'), readFileSync(path))
  }
  const headers = readFileSync(resolve(dist, '_headers'), 'utf8')
    .split(/\r?\n\s*\r?\n/)[0]
    .split(/\r?\n/)
    .slice(1)
  const server = createServer((req, res) => {
    const url = req.url?.split('?')[0] ?? ''
    const path = url === '/' ? '/index.html' : url
    const file = files.get(path)
    if (!file || !['GET', 'HEAD'].includes(req.method ?? '')) {
      res.writeHead(404).end()
      return
    }
    for (const row of headers) {
      const i = row.indexOf(':')
      if (i > 0) res.setHeader(row.slice(0, i).trim(), row.slice(i + 1).trim())
    }
    res.setHeader('Content-Type', types[extname(path)])
    res.setHeader('Content-Length', file.byteLength)
    res.setHeader(
      'Cache-Control',
      path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    )
    res.end(req.method === 'HEAD' ? undefined : file)
  })
  server.on('upgrade', (req, socket) => {
    if (req.url !== roomPath) socket.destroy()
  })
  const rooms = attachRooms(server)
  return { server, rooms }
}
if (import.meta.main) {
  const { server } = gameServer()
  const port = Number(process.env.PORT ?? 8787)
  const host = process.env.HOST ?? '0.0.0.0'
  server.listen(port, host, () => {
    const addresses =
      host === '0.0.0.0'
        ? Object.values(networkInterfaces())
            .flat()
            .filter((n) => n?.family === 'IPv4')
            .map((n) => n!.address)
        : [host]
    for (const address of addresses) console.log('cheese.com   http://' + address + ':' + port + '/')
    console.log('Keep this window open. Press Ctrl+C to stop the server and close its rooms.')
  })
}
