import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { gameServer } from '../server/index.ts'
import { groundPiece } from './interaction.mjs'
mkdirSync('.checks', { recursive: true })
const { server, rooms } = gameServer()
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = 'http://127.0.0.1:' + server.address().port + '/'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
const errors = []
async function player(mobile = false) {
  const page = await browser.newPage(
    mobile
      ? { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } }
      : { viewport: { width: 1440, height: 900 } },
  )
  page.setDefaultTimeout(5500)
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  await page.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args)
        if (this.url.endsWith('/api/room')) window.friendSocket = this
      }
    }
  })
  await page.goto(url)
  await page.locator('.friend-button').waitFor()
  return page
}
const btn = (page, name) => page.getByRole('button', { name, exact: true })
const sq = (page, key) => page.locator('[data-square="' + key + '"]')
const click = (p, s) => btn(p, s).click()
const saved = (p) => p.evaluate(() => localStorage.getItem('cheese.2.active'))
async function shot(p, name) {
  await p.waitForTimeout(225)
  await p.screenshot({ path: '.checks/' + name + '.png' })
}
const powers = (p) => p.locator('.power-content strong').allTextContents()
const digits = (p) => p.getByRole('textbox', { name: '房间号' })
try {
  const host = await player(),
    friend = await player(true)
  await shot(host, 'online')
  await shot(friend, 'online-small')
  await sq(host, 'e2').dragTo(sq(host, 'e4'))
  await sq(host, 'e4').and(host.locator('.recent')).waitFor()
  await click(host, '好友对战')
  const local = await saved(host)
  await shot(host, 'friends')
  await click(host, '执黑')
  await click(host, '5 分')
  await click(host, '创建房间')
  const code = await host.getByTestId('room-code').innerText()
  assert.match(code, /^[1-9]\d{5}$/)
  await shot(host, 'waiting')
  assert.equal(await host.locator('.grabbable').count(), 0)
  await btn(friend, '好友对战').tap()
  await digits(friend).fill('10000')
  await click(friend, '加入房间')
  await friend.getByRole('alert').waitFor()
  await digits(friend).fill(code)
  assert.equal(await digits(friend).inputValue(), code)
  await digits(friend).fill('http://192.168.1.100:8787/#room=123')
  assert.equal(await digits(friend).inputValue(), '')
  await digits(friend).fill('http://192.168.1.100:8787/#room=' + code)
  assert.equal(await digits(friend).inputValue(), code)
  await shot(friend, 'join')
  await btn(friend, '加入房间').tap()
  for (const p of [host, friend]) {
    await p.locator('dialog').waitFor({ state: 'detached' })
    await btn(p, '房间 ' + code).waitFor()
    assert.equal(await p.locator('.timer.w').innerText(), '05:00')
    assert.equal(await p.locator('.roll').count(), 0)
    assert.equal(await btn(p, '悔棋').count(), 0)
  }
  assert.equal(await host.locator('.sq').first().getAttribute('data-square'), 'h1')
  assert.equal(await friend.locator('.sq').first().getAttribute('data-square'), 'a8')
  assert.equal(await host.locator('.grabbable').count(), 0)
  const firstPowers = await powers(host)
  assert.equal(firstPowers.length, 6)
  assert.deepEqual(await powers(friend), firstPowers)
  await shot(host, 'host')
  await shot(friend, 'friend')
  const third = await player()
  await third.goto(url + '#room=' + code)
  assert.equal(await digits(third).inputValue(), code)
  await click(third, '加入房间')
  assert.match(await third.getByRole('alert').innerText(), /已满/)
  await third.close()
  await sq(friend, 'b1').tap()
  const skill = friend.locator('.sq:has(.target.skill)').first()
  const to = await skill.getAttribute('data-square')
  await skill.tap()
  for (const p of [host, friend]) {
    await groundPiece(p, to, true, '.white.knight')
    await groundPiece(p, 'b1', false)
  }
  assert.equal(await friend.locator('.grabbable').count(), 0)
  await click(host, '玩法说明')
  await host.waitForTimeout(1200)
  await click(host, '关闭')
  assert.notEqual(await host.locator('.timer.b').innerText(), '05:00')
  await sq(host, 'e7').dragTo(sq(host, 'e5'))
  await groundPiece(friend, 'e5', true, '.black.pawn')
  await friend.evaluate(() => window.friendSocket.close())
  await host.getByText('已断线', { exact: true }).waitFor()
  await btn(friend, '房间 ' + code).waitFor()
  await host.getByText('已断线', { exact: true }).waitFor({ state: 'detached' })
  await groundPiece(friend, 'e5', true, '.black.pawn')
  await friend.reload()
  await btn(friend, '房间 ' + code).waitFor()
  await groundPiece(friend, to, true, '.white.knight')
  assert.deepEqual(await powers(friend), firstPowers)
  await host.reload()
  await btn(host, '房间 ' + code).waitFor()
  await groundPiece(host, 'e5', true, '.black.pawn')
  await sq(friend, 'g2').tap()
  await sq(friend, 'g3').tap()
  await groundPiece(host, 'g3', true, '.white.pawn')
  await click(host, '认输')
  await click(host, '确认认输')
  for (const p of [host, friend]) assert.match(await p.locator('.ending h3').innerText(), /白方获胜/)
  await host.reload()
  await host.locator('.outcome').waitFor()
  assert.equal(await host.evaluate(() => JSON.parse(localStorage.getItem('cheese.2.recent')).length), 1)
  await host.locator('.outcome').click()
  await click(host, '再来一局')
  await click(friend, '接受再战')
  await host.locator('.grabbable').first().waitFor()
  await friend.locator('.ending').waitFor({ state: 'detached' })
  assert.notDeepEqual(await powers(host), firstPowers)
  assert.deepEqual(await powers(host), await powers(friend))
  assert.equal(await host.locator('.sq').first().getAttribute('data-square'), 'a8')
  await click(host, '离开')
  await click(host, '确认离开')
  assert.match(await friend.locator('.ending h3').innerText(), /黑方获胜/)
  await click(friend, '离开房间')
  await groundPiece(host, 'e4', true, '.white.pawn')
  assert.equal(await saved(host), local)
  await btn(friend, '好友对战').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Friend rooms: mobile join, identity, clocks, skills, rejoin, rematch, leave and local save passed',
  )
} catch (e) {
  console.error(e, errors.slice(0, 5))
  let i = 0
  for (const ctx of browser.contexts())
    for (const page of ctx.pages()) await shot(page, 'friend-fail-' + ++i)
  process.exitCode = 1
} finally {
  await browser.close()
  rooms.stop()
  server.close()
}
