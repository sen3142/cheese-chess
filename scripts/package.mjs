import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'

mkdirSync('release', { recursive: true })
const read = (path) => readFileSync(path)
const web = {}
for (const file of readdirSync('dist-web', { recursive: true, withFileTypes: true })) {
  if (file.isFile()) {
    const path = file.parentPath + '/' + file.name
    web[path.replaceAll('\\', '/').slice('dist-web/'.length)] = read(path)
  }
}
if (!web['index.html'] || !web['cheese-source.zip']) throw new Error('Run the web build first')
const put = (name, files) => {
  const data = zipSync(files, { level: 6 })
  writeFileSync('release/' + name + '.zip', data)
  console.log(name + '.zip · ' + data.length + ' bytes')
}
put('cheese-web', web)
// A portable runtime with only the files the server imports. Never copy
// local settings, sessions, arbitrary project files or all of node_modules.
const online = Object.fromEntries(Object.entries(web).map(([path, file]) => ['dist-web/' + path, file]))
for (const path of [
  'start-online.cmd',
  'LICENSE',
  'README.md',
  'DEPLOY.md',
  'package.json',
  'server/index.ts',
  'server/rooms.ts',
  'src/protocol.ts',
  'src/storage.ts',
  'src/game.ts',
  'src/match.ts',
  'src/rules.ts',
  ...[
    'index.js',
    'wrapper.mjs',
    'browser.js',
    'package.json',
    'LICENSE',
    ...readdirSync('node_modules/ws/lib')
      .filter((f) => f.endsWith('.js'))
      .map((f) => 'lib/' + f),
  ].map((f) => 'node_modules/ws/' + f),
]) {
  online[path] = read(path)
}
put('cheese-online', online)
