import { readFileSync, readdirSync } from 'node:fs'
import { zipSync, type Zippable } from 'fflate'
import type { Plugin } from 'vite'

const read = (file: string) => readFileSync(new URL('./' + file, import.meta.url))
const dependency = 'node_modules/@lichess-org/chessground'
const name = 'cheese-source.zip'
const notices = 'licenses.txt'

function licenseText() {
  const sources = [
    'LICENSE',
    ...['react', 'react-dom', 'scheduler', 'lucide-react', 'fflate', 'ws'].map(
      (id) => 'node_modules/' + id + '/LICENSE',
    ),
    'src/media/OFL-noto.txt',
    'src/media/OFL-nunito.txt',
  ]
  return Buffer.from(
    [
      'cheese.com — GPL-3.0-or-later\nChessground — Lichess Team, GPL-3.0-or-later\nhttps://github.com/lichess-org/chessground',
      ...sources.map((file) => file + '\n\n' + read(file).toString()),
    ].join('\n\n'),
  )
}

// Explicit public build inputs only. Never zip the working directory, local
// sessions, credentials, development screenshots, other builds or old artwork.
function archive() {
  const files: Zippable = {}
  const root = [
    'LICENSE',
    'README.md',
    'DEPLOY.md',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vite.config.ts',
    'sourceBundle.ts',
    'start-online.cmd',
    'index.html',
    '.gitignore',
  ]
  for (const file of root) files[file] = read(file)
  function include(dir: string, pattern: RegExp, dest = dir) {
    for (const entry of readdirSync(new URL('./' + dir + '/', import.meta.url), { withFileTypes: true })) {
      if (entry.isFile() && pattern.test(entry.name))
        files[dest + '/' + entry.name] = read(dir + '/' + entry.name)
    }
  }
  include('src', /^[\w.-]+\.(tsx?|css|svg)$/)
  include('src/media', /^(?:[\w-]+\.(wav|webp|woff2)|OFL-[\w-]+\.txt|CREDITS\.md)$/)
  include('scripts', /^package\.mjs$/)
  include('server', /^[\w.-]+\.ts$/)
  include('tests', /^[\w.-]+\.(mjs|ts)$/)
  include('web', /^(?:robots\.txt|site\.webmanifest|_headers)$/)
  include(dependency + '/src', /\.ts$/, 'vendor/chessground/src')
  for (const file of ['LICENSE', 'package.json', 'README.md', 'assets/chessground.base.css'])
    files['vendor/chessground/' + file] = read(dependency + '/' + file)
  files[notices] = licenseText()
  return Buffer.from(zipSync(files, { level: 6 }))
}

export function sourceBundle(offline: boolean): Plugin {
  const standalone = offline ? archive() : undefined
  const text = licenseText()
  return {
    name: 'cheese-source',
    config() {
      return {
        define: {
          __CHEESE_SOURCE__: JSON.stringify(
            standalone ? 'data:application/zip;base64,' + standalone.toString('base64') : './' + name,
          ),
          __CHEESE_LICENSE__: JSON.stringify(
            standalone ? 'data:text/plain;charset=utf-8;base64,' + text.toString('base64') : './' + notices,
          ),
        },
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/' + name && req.url !== '/' + notices) return next()
        const source = req.url === '/' + name
        res.setHeader('Content-Type', source ? 'application/zip' : 'text/plain; charset=utf-8')
        res.end(source ? archive() : text)
      })
    },
    generateBundle() {
      if (offline) return
      this.emitFile({ type: 'asset', fileName: name, source: archive() })
      this.emitFile({ type: 'asset', fileName: notices, source: text })
    },
  }
}
