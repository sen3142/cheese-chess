import assert from 'node:assert/strict'

const square = (page, name) => page.locator('[data-square="' + name + '"]')
const center = async (el) => {
  const box = await el.boundingBox()
  assert(box, 'Square is visible')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
// Piece nodes belong to Chessground, which reuses them by color and role.
export async function groundPiece(page, sq, present = true, classes = '') {
  await page.waitForFunction(
    ({ sq, present, classes }) => {
      const pieces = [...document.querySelectorAll('cg-board > piece:not(.fading)' + classes)]
      return pieces.some((node) => node.cgKey === sq && node.querySelector('svg.piece')) === present
    },
    { sq, present, classes },
  )
}

export async function annotations(page) {
  const start = await center(square(page, 'e2'))
  const end = await center(square(page, 'e4'))
  const right = { button: 'right' }
  const shapes = page.locator('svg.cg-shapes,svg.cg-shapes-below')
  await square(page, 'e2').click(right)
  await shapes.locator('circle').first().waitFor({ state: 'attached' })
  await page.mouse.move(start.x, start.y)
  await page.mouse.down(right)
  await page.mouse.move(end.x, end.y, { steps: 10 })
  await shapes.locator('line').first().waitFor({ state: 'attached' })
  await page.mouse.up(right)
  await page.keyboard.press('Escape')
  await shapes.locator('line,circle').first().waitFor({ state: 'detached' })
  await groundPiece(page, 'e2')
  assert.equal(await page.locator('.sq.recent').count(), 0)
}
async function atCenter(page, selector, expected, delta = 2) {
  await page.waitForFunction(
    ({ selector, expected, delta }) => {
      const el = document.querySelector(selector)
      if (!el) return false
      const b = el.getBoundingClientRect()
      return Math.hypot(b.x + b.width / 2 - expected.x, b.y + b.height / 2 - expected.y) < delta
    },
    { selector, expected, delta },
  )
}
const clean = async (page) => {
  await page.locator('cg-board > piece.dragging').waitFor({ state: 'detached' })
  assert.equal(
    await page.locator('[data-drop],[data-holding]').count(),
    0,
    'No stuck piece or drop highlight',
  )
}

export async function mouseMoves(page) {
  const button = (name) => page.getByRole('button', { name, exact: true })
  const source = square(page, 'e2'),
    target = square(page, 'e4')
  const grab = async () => {
    const { x, y } = await center(source)
    await page.mouse.move(x, y)
    await page.mouse.down()
    assert.equal(await page.locator('cg-board > piece.dragging').count(), 1)
    assert.equal(await target.locator('.target').count(), 1)
  }
  const moveTo = async (cell, steps = 1) => {
    const { x, y } = await center(cell)
    await page.mouse.move(x, y, { steps })
    return { x, y }
  }

  await grab()
  await moveTo(square(page, 'f5'))
  assert.equal(await square(page, 'f5').getAttribute('data-drop'), 'invalid')
  await page.mouse.up()
  await clean(page)
  await groundPiece(page, 'e2')
  await grab()
  await page.mouse.move(5, 5)
  await page.mouse.up()
  await clean(page)
  await grab()
  await moveTo(target)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await clean(page)
  assert.equal(await source.getAttribute('aria-pressed'), 'false')
  await groundPiece(page, 'e2')

  // The cursor and the dragged piece stay together, including after a board flip.
  for (const flipped of [true, false]) {
    await button('翻转').click()
    await grab()
    const dest = await moveTo(target, flipped ? 1 : 12)
    await atCenter(page, 'cg-board > piece.dragging svg', dest)
    assert.equal(await target.getAttribute('data-drop'), 'legal')
    if (!flipped) await page.screenshot({ path: '.checks/drag.png' })
    await page.mouse.up()
    await groundPiece(page, 'e4')
    const landed = await page.evaluate(() => {
      const el = [...document.querySelectorAll('cg-board > piece')].find((p) => p.cgKey === 'e4')
      const b = el.getBoundingClientRect()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    })
    assert(Math.hypot(landed.x - dest.x, landed.y - dest.y) < 3, 'Drag does not replay from the source')
    await clean(page)
    await button('悔棋').click()
  }
  console.log('Drag, invalid drop, cancellation and flipped board: passed')
}

export async function touchMoves(page) {
  const session = await page.context().newCDPSession(page)
  const touch = (type, pt) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [pt] : [] })
  const source = square(page, 'e2'),
    target = square(page, 'e4')
  const dest = await center(target)
  const controls = await center(page.locator('.controls'))
  for (const cancel of [true, false]) {
    await touch('touchStart', await center(source))
    await touch('touchMove', dest)
    await page.locator('[data-square=e4][data-drop=legal]').waitFor({ state: 'attached', timeout: 2000 })
    await atCenter(page, 'cg-board > piece.dragging', dest)
    const lifted = await center(page.locator('cg-board > piece.dragging svg'))
    assert(Math.abs(lifted.x - dest.x) < 2 && dest.y - lifted.y > 18, 'Show piece above fingertip')
    assert.equal(await page.evaluate(() => window.scrollY), 0)
    assert.deepEqual(await center(page.locator('.controls')), controls)
    if (!cancel) await page.screenshot({ path: '.checks/drag-touch.png' })
    await touch(cancel ? 'touchCancel' : 'touchEnd')
    await clean(page)
    await groundPiece(page, cancel ? 'e2' : 'e4')
  }
  await session.detach()
  await page.getByRole('button', { name: '悔棋', exact: true }).tap()
  console.log('Touch drag, interrupted gesture and stable controls: passed')
}

// Observe actual Web Audio uploads without substituting buffers or bypassing playback.
export async function sounds(page) {
  const btn = (name) => page.getByRole('button', { name, exact: true })
  await page.evaluate(() => {
    window.sampleStarts = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const samples = this.buffer.getChannelData(0)
      const power = samples.reduce((sum, s) => sum + s * s, 0) / samples.length
      window.sampleStarts.push({ frames: samples.length, power, at: args[0] })
      return start.apply(this, args)
    }
    const set = AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime = function (...args) {
      window.level = args[0]
      return set.apply(this, args)
    }
  })
  await page.locator('input[type=range]').fill('40')
  assert.equal(await page.evaluate(() => window.level), 0.4)
  await btn('海盐蓝').click()
  assert.equal(await page.locator('main').getAttribute('data-theme'), 'ocean')
  await page.screenshot({ path: '.checks/settings.png' })
  await btn('鼠尾草').click()
  await btn('试听走子').click()
  await btn('试听吃子').click()
  await btn('试听技能').click()
  await page.waitForFunction(() => window.sampleStarts.length >= 4)
  const hits = await page.evaluate(() => window.sampleStarts)
  assert.equal(hits.length, 4)
  assert(
    hits.every((s) => s.power > 0.00001),
    'Decoded audio contains a signal',
  )
  assert.notEqual(hits[0].frames, hits[1].frames)
  assert(hits[3].at > hits[2].at, 'Skill has a second delayed sound')
  await btn('静音').click()
  assert.equal(await page.evaluate(() => window.level), 0)
  assert(await btn('试听走子').isDisabled())
  await btn('恢复声音').click()
  assert.equal(await page.evaluate(() => window.level), 0.4)
  console.log('Board theme, offline sound playback, volume and mute: passed')
}
