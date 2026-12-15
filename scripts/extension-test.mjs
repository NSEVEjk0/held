import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.BASE_URL || 'http://localhost:5173'
const API = process.env.HELD_API_URL || 'http://localhost:8787'
const EXTENSION = new URL('../extension', import.meta.url).pathname
function resolveChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)
  return candidates.find((candidate) => existsSync(candidate))
}
const EXECUTABLE = resolveChrome()
const BROWSER_OPTIONS = EXECUTABLE ? { executablePath: EXECUTABLE } : {}

let failures = 0
function check(label, condition) {
  if (condition) console.log(`✓ ${label}`)
  else {
    failures++
    console.error(`✗ ${label}`)
  }
}

const health = await fetch(`${API}/health`).catch(() => null)
if (!health?.ok) {
  console.error(`Start the API first: npm run api (${API})`)
  process.exit(1)
}

const profile = mkdtempSync(join(tmpdir(), 'held-ext-'))
const context = await chromium.launchPersistentContext(profile, {
  headless: true,
  ...BROWSER_OPTIONS,
  args: [
    '--no-sandbox',
    `--disable-extensions-except=${EXTENSION}`,
    `--load-extension=${EXTENSION}`,
  ],
  viewport: { width: 1440, height: 900 },
})

try {
  await context.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => null)
  check('extension service worker loads', context.serviceWorkers().length > 0)

  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(`${BASE}/dm-demo.html`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('Held panel appears on the DM page', (await page.locator('.held-panel').count()) === 1)

  await page.click('#stranger')
  await page.waitForSelector('.held-inline', { timeout: 8000 })
  check('stranger DM creates a paywall card', (await page.locator('.held-inline').count()) === 1)
  check('unpaid message is locked', (await page.locator('.held-locked').count()) === 1)

  const card = page.locator('.held-inline').first()
  const copy = await card.innerText()
  check('paywall names the price', copy.includes('$15'))
  await card.locator('.held-send').click()
  await page.waitForTimeout(500)
  check('paywall is sent into the thread', (await page.locator('.msg.out').count()) >= 1)

  await card.locator('.held-pay').click()
  await page.waitForSelector('.held-inline.is-paid', { timeout: 8000 })
  check('payment unlocks the message', (await page.locator('.held-locked').count()) === 0)
  check('held amount is shown after payment', (await card.innerText()).includes('held until'))

  await page.fill('#composer', 'Send the portfolio link and I will mark up the first three pieces.')
  await page.click('#send')
  await page.waitForSelector('.held-inline.is-answered', { timeout: 8000 })
  check('creator reply releases the payment', (await card.innerText()).includes('released'))
  check('no page errors in the mock DM page', errors.length === 0)
} finally {
  await context.close()
  rmSync(profile, { recursive: true, force: true })
}

if (failures) {
  console.error(`\n${failures} extension check(s) failed`)
  process.exit(1)
}
console.log('\nExtension passed')
