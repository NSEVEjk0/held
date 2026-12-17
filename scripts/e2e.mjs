import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5180'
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

function ok(label) {
  console.log(`✓ ${label}`)
}

function fail(message) {
  console.error(`✗ ${message}`)
  process.exitCode = 1
}

const browser = await chromium.launch({ ...BROWSER_OPTIONS, args: ['--no-sandbox'] })

async function freshPage() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  return { context, page }
}

// 1. Send a guaranteed message and settle it with a reply.
{
  const { context, page } = await freshPage()
  await page.goto(`${BASE}/#/c/maya`)
  await page.fill('#message', 'Can you look at our onboarding step one?')
  await page.click('button:has-text("Hold $15 and send")')
  await page.waitForSelector('text=is held')
  const heldCopy = await page.textContent('.sent p')
  heldCopy?.includes('$18 comes back automatically') ? ok('guarantee shows the $18 refund') : fail('refund copy missing')

  await page.click('a:has-text("Open Maya\'s inbox")')
  await page.waitForSelector('text=Ada N.')
  const body = await page.textContent('.inbox-list')
  body?.includes('Can you look at our onboarding step one?') ? ok('message lands in the creator inbox') : fail('message not in inbox')

  await page.fill('.held-box textarea', 'Start by cutting the copy to one sentence.')
  await page.click('button:has-text("Send reply")')
  await page.waitForSelector('.pill-answered')
  ok('reply settles the escrow')

  const refreshed = await page.textContent('.inbox-list')
  refreshed?.includes('$15 released') ? ok('payment release is shown') : fail('release note missing')

  await page.click('a:has-text("Receipt")')
  await page.waitForSelector('text=Escrow receipt')
  const receipt = await page.textContent('main')
  receipt?.includes('Reply received') ? ok('receipt records the reply') : fail('receipt missing reply step')
  await context.close()
}

// 2. Ignore a guarantee and let the clock refund it.
{
  const { context, page } = await freshPage()
  await page.goto(`${BASE}/#/inbox?as=maya`)
  await page.waitForSelector('.held-box')
  await page.click('button:has-text("Clock controls")')
  await page.click('button:has-text("+24 hours")')
  await page.waitForSelector('text=Refunded automatically')
  const copy = await page.textContent('.inbox-list')
  copy?.includes('$18 returned') ? ok('ghost refund returns amount + penalty') : fail('refund amount wrong')

  const bond = await page.goto(`${BASE}/#/c/maya`).then(() => page.textContent('.profile-stats'))
  bond?.includes('$117') ? ok('bond drops by the penalty') : fail(`bond not reduced: ${bond}`)

  const score = await page.textContent('.profile-stats')
  score?.includes('98%') ? fail('score should fall after a ghost') : ok('promise score falls')
  await context.close()
}

// 3. A reply after the deadline is refused.
{
  const { context, page } = await freshPage()
  await page.goto(`${BASE}/#/inbox?as=maya`)
  await page.waitForSelector('.held-box')
  await page.click('button:has-text("Clock controls")')
  await page.click('button:has-text("+24 hours")')
  await page.waitForSelector('text=Refunded automatically')
  const hasReplyBox = await page.locator('.held-box').count()
  hasReplyBox === 0 ? ok('expired guarantee no longer offers a reply') : fail('reply box still visible after expiry')
  await context.close()
}

// 4. The product is the gateway, not the old inbox app.
{
  const { context, page } = await freshPage()
  await page.goto(`${BASE}/`)
  const home = await page.textContent('main')
  home?.includes('Your DMs') ? ok('home leads with the DM paywall') : fail('home hero missing')
  home?.includes('not another inbox') ? ok('home says it is not another inbox') : fail('plugin framing missing')
  ;(await page.locator('text=Creators who back their replies').count()) === 0
    ? ok('the old marketplace is not the home page')
    : fail('old marketplace still on home')

  await page.goto(`${BASE}/#/flow`)
  await page.waitForSelector('.paywall-bubble')
  ok('flow starts with a paywalled stranger DM')
  await page.click('button:has-text("Pay $15")')
  await page.waitForSelector('text=Payment held')
  ok('payment delivers the message into the creator panel')

  await page.fill('.flow-card textarea', 'Send the portfolio link and I will mark up the first three pieces.')
  await page.click('button:has-text("Send reply")')
  await page.waitForSelector('text=Answered')
  const answered = await page.textContent('main')
  answered?.includes('$15') && answered.includes('released')
    ? ok('the creator reply releases the payment')
    : fail('release copy missing')

  await page.click('button:has-text("Run it again")')
  await page.waitForSelector('.paywall-bubble')
  await page.click('button:has-text("Pay $15")')
  await page.waitForSelector('text=Advance 24h')
  await page.click('button:has-text("Advance 24h")')
  await page.waitForSelector('text=Refunded')
  const refunded = await page.textContent('main')
  refunded?.includes('$18') ? ok('the missed deadline refunds amount + penalty') : fail('refund total missing')

  await page.goto(`${BASE}/#/api`)
  const api = await page.textContent('main')
  api?.includes('The gateway is the product') ? ok('API reference renders') : fail('API page missing')
  api?.includes('/v1/inbound') ? ok('API documents inbound') : fail('inbound endpoint missing')

  await page.goto(`${BASE}/dm-demo.html`)
  await page.click('#stranger')
  ;(await page.locator('.msg.in').count()) === 1
    ? ok('mock X DM page accepts a stranger message')
    : fail('mock DM page did not append a message')

  const demoNav = await page.locator('.nav-links a[href="#/demo"]').count()
  demoNav === 0 ? ok('main site has no demo video page') : fail('demo video page still linked on main site')
  const zipResponse = await page.request.get(`${BASE}/held-extension.zip`)
  zipResponse.status() === 200 ? ok('plugin download is served') : fail(`plugin zip missing: ${zipResponse.status()}`)

  await page.goto(`${BASE}/#/live`)
  await page.waitForSelector('.live-page')
  ok('live Fiber page renders')

  await page.goto(`${BASE}/#/proof`)
  await page.waitForSelector('.proof-page')
  const proof = await page.textContent('main')
  proof?.includes('0x11e088e94d55de98383c2f38dd892766ce5af433bf3097a1de5d6f5683c00e5a')
    ? ok('proof page publishes the real Fiber testnet payment hash')
    : fail('proof page missing payment hash')

  await page.goto(`${BASE}/#/console`)
  await page.waitForSelector('.console-ribbon')
  ok('the old escrow app is labeled as the console')
  await context.close()
}

await browser.close()

if (process.exitCode) {
  console.error('\nE2E failed')
} else {
  console.log('\nE2E passed')
}
