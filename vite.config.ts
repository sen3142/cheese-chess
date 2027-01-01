import type { Server } from 'node:http'
import { attachRooms } from './server/rooms'
import { sourceBundle } from './sourceBundle'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
const licenses = ['nunito', 'noto'].map((id) => read('./src/media/OFL-' + id + '.txt')).join('\n\n')

function website(): Plugin {
  const origin = process.env.SITE_URL ? new URL(process.env.SITE_URL) : null
  if (
    origin &&
    (!['https:', 'http:'].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash)
  ) {
    throw new Error('SITE_URL 应为网站的公开地址，不含查询参数、锚点或账号。')
  }
  if (origin && !origin.pathname.endsWith('/')) origin.pathname += '/'
  return {
    name: 'web-metadata',
    transformIndexHtml() {
      return [
        { tag: 'link', attrs: { rel: 'manifest', href: './site.webmanifest' } },
        ...(origin
          ? [
              { tag: 'link', attrs: { rel: 'canonical', href: origin.href } },
              { tag: 'meta', attrs: { property: 'og:url', content: origin.href } },
            ]
          : []),
      ]
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries({
        'cheese.svg': read('./src/cheese.svg'),
        'font-licenses.txt': licenses,
      }))
        this.emitFile({ type: 'asset', fileName, source })
    },
  }
}

export default defineConfig(({ mode, command }) => {
  const web = mode === 'web'
  return {
    base: './',
    publicDir: web ? 'web' : false,
    build: web ? { outDir: 'dist-web', assetsInlineLimit: 0 } : { outDir: 'dist' },
    plugins: [
      react(),
      {
        name: 'cheese-rooms',
        configureServer({ httpServer }) {
          if (httpServer) attachRooms(httpServer as Server)
        },
        configurePreviewServer({ httpServer }) {
          if (httpServer) attachRooms(httpServer as Server)
        },
      },
      sourceBundle(command === 'build' && !web),
      ...(web
        ? [website()]
        : [
            {
              name: 'embedded-font-licenses',
              transformIndexHtml(html: string) {
                return html.replace(
                  '</body>',
                  '<template id="font-licenses">' + licenses + '</template>\n</body>',
                )
              },
            },
            viteSingleFile(),
          ]),
    ],
  }
})
