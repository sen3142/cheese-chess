import { annotations, groundPiece } from './interaction.mjs'
import { initial, apply, legal, square as notation } from '../src/game.ts'
import { kinds, forms } from '../src/rules.ts'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

mkdirSync('.checks', { recursive: true })
const files = new Map(
  readdirSync('dist-web', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => [f.name, readFileSync(resolve(f.parentPath, f.name))]),
)
const csp = files
  .get('_headers')
  .toString()
  .match(/Content-Security-Policy: ([^\r\n]+)/)[1]
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.zip': 'application/zip',
  '.webmanifest': 'application/manifest+json',
}
const server = createServer((req, res) => {
  const file = req.url === '/game/' ? 'index.html' : req.url.match(/^\/game\/(?:assets\/)?([\w.-]+)$/)?.[1]
  if (!file || !files.has(file)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': mime[extname(file)] ?? 'text/plain',
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(files.get(file))
})
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = 'http://127.0.0.1:' + server.address().port + '/game/'
const offline = pathToFileURL(resolve('dist/index.html')).href
const errors = []
const btn = (page, name) => page.getByRole('button', { name, exact: true })
const square = (page, name) => page.locator('[data-square="' + name + '"]')
function monitor(page) {
  page.setDefaultTimeout(5500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url())
  })
  page.on('console', (m) => {
    if (m.type() === 'error' && !errors.includes(m.text())) errors.push(m.text())
  })
}
const count = async (page, n) =>
  page.waitForFunction(
    (target) => JSON.parse(localStorage.getItem('cheese.2.active')).moves.length === target,
    n,
  )
async function shot(page, name) {
  await page.waitForTimeout(180)
  await page.screenshot({ path: '.checks/' + name + '.png' })
}
async function verifySource(page) {
  await btn(page, '玩法说明').click()
  const get = async (name, filename) => {
    const pending = page.waitForEvent('download')
    await page.getByRole('link', { name, exact: true }).click()
    const dl = await pending
    assert.equal(dl.suggestedFilename(), filename)
    return readFileSync(await dl.path())
  }
  const source = unzipSync(await get('下载本版源码', 'cheese-source.zip'))
  for (const file of ['src/ground.ts', 'src/game.ts', 'LICENSE', 'package-lock.json', 'vite.config.ts']) {
    assert(Buffer.from(source[file]).equals(readFileSync(file)), file)
  }
  assert(source['vendor/chessground/src/chessground.ts'])
  assert(!Object.keys(source).some((p) => /^(node_modules|\.checks|\.env|dist|src\/assets)/.test(p)))
  const terms = await get('许可与署名', 'licenses.txt')
  assert.match(terms.toString(), /Chessground .*GPL-3.0-or-later/)
  assert(terms.equals(source['licenses.txt']))
  await btn(page, '关闭').click()
}

// Play a real sequence for every form and compare the resulting Chessground
// pieces and charge markers with the rules engine, including secondary pieces.
async function skills() {
  const scenarios = {
    astral: 'e1d3',
    guardian: 'g1f3 a7a6 e2e3 a6a5 f1e2 b7b6 h1f1 b6b5 e1f1',
    blink: 'e1c3',
    storm: 'd1c3',
    switch: 'd1g1',
    rift: 'd1d3',
    cannon: 'a1a7',
    castle: 'a1a3',
    bastion: 'b2b3 h7h6 a1b2',
    revive: 'e2e4 d7d5 f1d3 d5e4 d3d4',
    mist: 'c2c3 h7h6 c1c2',
    prism: 'c1e3',
    thunder: 'b1b3',
    wind: 'b1c4',
    shadow: 'b1d3',
    lance: 'e2e4 e7e5 e4e5',
    scout: 'e2e4 h7h6 e4d4',
    charge: 'e2e3 h7h6 e3e5',
  }
  const roles = { k: 'king', q: 'queen', b: 'bishop', n: 'knight', r: 'rook', p: 'pawn' }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  monitor(page)
  await page.goto(url)
  async function verify(pos, id) {
    const expected = pos.cells
      .flatMap((piece, i) => (piece ? [[notation(i), piece.side, roles[piece.kind], !!piece.spent]] : []))
      .sort()
    const actual = await page.evaluate(() =>
      [...document.querySelectorAll('cg-board > piece:not(.fading)')]
        .map((el) => [
          el.cgKey,
          el.querySelector('svg.piece').classList.contains('b') ? 'b' : 'w',
          el.cgPiece.split(' ')[1],
          !!document.querySelector('[data-square="' + el.cgKey + '"] .spent'),
        ])
        .sort(),
    )
    assert.deepEqual(actual, expected, id)
  }
  for (const kind of kinds)
    for (const form of forms[kind]) {
      const id = form.id
      const loadout = Object.fromEntries(
        kinds.map((k) => [
          k,
          k === kind ? form : k === 'p' ? forms.p.find((p) => p.id === 'scout') : forms[k][0],
        ]),
      )
      await page.evaluate(
        (skills) =>
          localStorage.setItem(
            'cheese.2.active',
            JSON.stringify({
              at: Date.now(),
              minutes: 0,
              time: { w: 0, b: 0 },
              moves: [],
              result: null,
              skills,
            }),
          ),
        kinds.map((k) => loadout[k].id),
      )
      await page.reload()
      let pos = initial(loadout)
      const steps = scenarios[id].split(' ')
      for (const [n, str] of steps.entries()) {
        const move = legal(pos).find((m) => notation(m.from) + notation(m.to) === str)
        assert(move, id + ' ' + str)
        const from = square(page, notation(move.from)),
          to = square(page, notation(move.to))
        if (n === steps.length - 1) {
          assert.equal(move.skill, id)
          await from.click()
          await to.locator('.target.skill').waitFor({ state: 'attached' })
        }
        await from.dragTo(to)
        await count(page, n + 1)
        const previous = pos
        pos = apply(pos, move)
        if (move.skill === id) {
          await verify(pos, id)
          if (id === 'revive') {
            await page.reload()
            await groundPiece(page, 'd4')
            await verify(pos, id)
            await btn(page, '悔棋').click()
            await count(page, n)
            await verify(previous, id + ' undo')
          }
        }
      }
    }
  await page.close()
  console.log('All skill destinations, rendered pieces, charges, revival reload and undo: passed')
}

async function versusComputer(address) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  monitor(page)
  await page.addInitScript(() => {
    window.replies = []
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', (e) => window.replies.push(e.data))
      }
    }
  })
  await page.goto(address)
  const click = (name) => btn(page, name).click()
  await btn(page, '挑战电脑').waitFor()
  await page.evaluate(() => document.fonts.ready)
  if (address === url) await shot(page, 'launch')
  await verifySource(page)
  await annotations(page)
  await click('挑战电脑')
  assert.equal(await btn(page, '人机对弈').getAttribute('aria-pressed'), 'true')
  await click('不限时')
  await shot(page, 'versus-computer')
  await click('开始对局')
  await square(page, 'e2').dragTo(square(page, 'e4'))
  await count(page, 1)
  assert.equal(await page.locator('.grabbable').count(), 0)
  await click('悔棋')
  await page.waitForTimeout(950)
  await count(page, 0)
  await groundPiece(page, 'e2')
  await square(page, 'b1').click()
  await page.locator('.sq:has(.target.skill)').first().click()
  await count(page, 2)
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('cheese.2.active')))
  assert(record.skills.length === 6)
  const reply = await page.evaluate(() => window.replies.at(-1))
  assert(reply, 'Computer worker returned a move')
  assert.deepEqual(record.moves[1].slice(0, 2), [reply.from, reply.to])
  await page.reload()
  await page.locator('.active .player-name').waitFor()
  assert.match(await page.locator('.active .player-name').textContent(), /你/)
  await click('悔棋')
  await count(page, 0)
  await click('新对局')
  await click('执黑')
  await click('入门')
  await page.locator('.mode-choices button').last().click()
  await click('开始对局')
  await count(page, 1)
  assert.equal(await page.locator('.sq').first().getAttribute('data-square'), 'h1')
  assert(await btn(page, '悔棋').isDisabled())
  await square(page, 'e7').click()
  await square(page, 'e5').click()
  await count(page, 3)
  await click('悔棋')
  await count(page, 1)
  await click('认输')
  await click('确认认输')
  assert.match(await page.locator('dialog').innerText(), /白方获胜/)
  await click('关闭')
  await click('新对局')
  await click('本地双人')
  await click('开始对局')
  await square(page, 'g1').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Enter')
  await count(page, 1)
  await click('我的对局')
  if (address === url) await shot(page, 'library')
  const waiting = page.waitForEvent('download')
  await click('导出当前棋局')
  const saved = await waiting
  const backup = readFileSync(await saved.path())
  assert.equal(JSON.parse(backup).game.moves.length, 1)
  await page.locator('.open-save').first().click()
  await page.locator('.outcome').waitFor()
  await click('我的对局')
  await page.locator('.open-save').first().click()
  await groundPiece(page, 'f3')
  await click('我的对局')
  await page.locator('.remove-save').first().click()
  await click('确认删除')
  assert.equal(await page.locator('.archive-row').count(), 0)
  const input = page.locator('.transfer input')
  await input.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"cheese-game-v1","game":{"minutes":6}}'),
  })
  await page.locator('[role=alert]').waitFor()
  await click('关闭')
  await click('新对局')
  await click('开始对局')
  await count(page, 0)
  await click('我的对局')
  await input.setInputFiles({ name: 'game.json', mimeType: 'application/json', buffer: backup })
  await click('确认导入')
  await count(page, 1)
  await groundPiece(page, 'f3')
  assert.equal(await page.locator('.notice').count(), 0)
  await page.close()
  console.log(
    (address === url ? 'Web' : 'Offline') +
      ' worker, both sides, interruption, undo, keyboard, resume and archive: passed',
  )
}

try {
  await skills()
  await versusComputer(url)
  await versusComputer(offline)

  const mobile = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 640 },
  })
  monitor(mobile)
  await mobile.goto(url)
  await btn(mobile, '挑战电脑').tap()
  await shot(mobile, 'versus-mobile')
  await btn(mobile, '开始对局').tap()
  await square(mobile, 'e2').tap()
  await square(mobile, 'e4').tap()
  await count(mobile, 2)
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth === innerWidth))
  await mobile.evaluate(() => {
    localStorage.setItem('cheese.2.active', '{"moves":[{}]}')
    localStorage.setItem('cheese.2.prefs', '{"volume":-10,"board":"broken"}')
  })
  await mobile.reload()
  await mobile.locator('.notice').waitFor()
  assert.equal(await mobile.locator('cg-board > piece .piece').count(), 32)
  assert.equal(await mobile.locator('main').getAttribute('data-theme'), 'sage')
  await mobile.close()
  const shared = await browser.newContext()
  const first = await shared.newPage()
  monitor(first)
  await first.goto(url)
  await btn(first, '挑战电脑').waitFor()
  const second = await shared.newPage()
  monitor(second)
  await second.goto(url)
  await btn(second, '挑战电脑').waitFor()
  await square(first, 'e2').dragTo(square(first, 'e4'))
  await btn(second, '载入最新棋局').click()
  await groundPiece(second, 'e4')
  await shared.close()
  const legacy = await browser.newPage()
  monitor(legacy)
  await legacy.addInitScript(() => {
    const time = { w: 600000, b: 600000 }
    const match = {
      minutes: 10,
      frames: [
        { pos: { loadout: null }, time },
        { move: { from: 52, to: 36 }, time },
      ],
      result: null,
    }
    localStorage.setItem('arcane.1.match', JSON.stringify(match))
    localStorage.setItem('arcane.1.time', JSON.stringify({ w: 600000, b: 440000 }))
    localStorage.setItem('arcane.1.prefs', JSON.stringify({ board: 'wood' }))
  })
  await legacy.goto(url)
  await groundPiece(legacy, 'e4')
  await count(legacy, 1)
  assert.equal(await legacy.locator('main').getAttribute('data-theme'), 'wood')
  assert.match(await legacy.locator('.active .timer').innerText(), /07:/)
  await legacy.close()
  const denied = await browser.newPage()
  monitor(denied)
  await denied.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage disabled')
      },
    }),
  )
  await denied.goto(url)
  await denied.locator('.notice').waitFor()
  await square(denied, 'e2').dragTo(square(denied, 'e4'))
  await groundPiece(denied, 'e4')
  await denied.close()
  assert.deepEqual(errors, [])
  console.log('Mobile, corrupt saves, denied storage and CSP: passed')
} catch (err) {
  console.error(err, errors)
  for (const context of browser.contexts())
    for (const page of context.pages()) await shot(page, 'release-failure')
  process.exitCode = 1
} finally {
  await browser.close()
  server.close()
}
