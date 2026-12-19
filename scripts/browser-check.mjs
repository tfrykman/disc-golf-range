import { chromium } from 'playwright'
import fs from 'node:fs'

const out = '/tmp/range-check'
fs.mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
})

const errors = []

async function attach(page, label) {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${label} console: ${msg.text()}`)
  })
}

async function throwMouse(page) {
  const box = await page.locator('#range').boundingBox()
  const y = box.y + box.height * 0.62
  const startX = box.x + box.width * 0.42
  await page.mouse.move(startX, y)
  await page.mouse.down()
  await page.mouse.move(startX + 240, y, { steps: 8 })
  await page.waitForTimeout(30)
  await page.mouse.move(startX - 50, y - 8, { steps: 8 })
  await page.waitForTimeout(220)
  await page.mouse.up()
}

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await attach(desktop, 'desktop')
await desktop.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
await desktop.waitForTimeout(800)
await desktop.screenshot({ path: `${out}/desktop-help.png` })
await desktop.click('#help-close')
await desktop.waitForTimeout(300)
await desktop.screenshot({ path: `${out}/desktop-tee.png` })

const guideHiddenBefore = await desktop.locator('#guide').evaluate((el) => el.classList.contains('hidden'))
await throwMouse(desktop)
await desktop.waitForTimeout(400)
const stateAfterThrow = await desktop.evaluate(() => window.__range.getState())
await desktop.screenshot({ path: `${out}/desktop-flight.png` })
await desktop.waitForTimeout(7000)
const stateAfterLand = await desktop.evaluate(() => window.__range.getState())
await desktop.screenshot({ path: `${out}/desktop-landed.png` })

await desktop.evaluate(() => window.__range.reset())
await desktop.click('#disc-card')
await desktop.click('[data-disc="nuke-em"]')
const discAfter = await desktop.evaluate(() => window.__range.getState().disc)
await desktop.click('[data-wind="random"]')
const windAfter = await desktop.evaluate(() => window.__range.getState().wind)
await desktop.evaluate(() => {
  window.__range.setDisc('mamba-lite')
  window.__range.setWind(12, 90)
  window.__range.throwShot({ hyzerDeg: 16, noseDeg: 0, speedMph: 56, spinRpm: 1100 })
})
await desktop.waitForTimeout(1200)
await desktop.screenshot({ path: `${out}/desktop-mamba.png` })
await desktop.waitForTimeout(8000)
const mamba = await desktop.evaluate(() => window.__range.getState().result)

const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
await attach(mobile, 'mobile')
await mobile.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
await mobile.waitForTimeout(600)
await mobile.click('#help-close')
await mobile.screenshot({ path: `${out}/mobile-tee.png` })
const mbox = await mobile.locator('#range').boundingBox()
const my = mbox.y + mbox.height * 0.62
const mx = mbox.x + mbox.width * 0.35
await mobile.touchscreen.tap(mx, my)
// touch drag via CDP-like mouse fallback if touchscreen has no drag: use pointer events
await mobile.evaluate(async ({ mx, my }) => {
  const canvas = document.querySelector('#range')
  const fire = (type, x, y) => {
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'touch',
      button: 0,
    }))
  }
  fire('pointerdown', mx, my)
  for (let i = 1; i <= 10; i += 1) fire('pointermove', mx + i * 16, my)
  await new Promise((r) => setTimeout(r, 40))
  for (let i = 1; i <= 12; i += 1) fire('pointermove', mx + 160 - i * 18, my)
  await new Promise((r) => setTimeout(r, 180))
  fire('pointerup', mx - 40, my)
}, { mx, my })
await mobile.waitForTimeout(500)
const mobileState = await mobile.evaluate(() => window.__range.getState())
await mobile.screenshot({ path: `${out}/mobile-flight.png` })

const report = {
  errors,
  guideHiddenBefore,
  stateAfterThrow: { mode: stateAfterThrow.mode, shape: stateAfterThrow.result?.shape, carry: stateAfterThrow.result?.carryFt },
  stateAfterLand: { mode: stateAfterLand.mode, total: stateAfterLand.result?.totalFt },
  discAfter,
  windAfter,
  mamba: mamba ? { shape: mamba.shape, carry: mamba.carryFt, offline: mamba.offlineFt } : null,
  mobileState: { mode: mobileState.mode, carry: mobileState.result?.carryFt },
}
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
await browser.close()
if (errors.length) process.exit(1)
