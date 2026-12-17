/**
 * Held gateway API. A reference Node server for the plugin and the hosted
 * simulator. State is in memory; swap `Store` for a database in production.
 *
 * Run: npm run api
 * Auth: Authorization: Bearer held_demo_key
 */
import http from 'node:http'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  attachInvoice,
  bondAfterGhost,
  declineCharge,
  inbound,
  payCharge,
  refundCharge,
  replyToCharge,
} from '../src/lib/gateway.ts'
import { FiberRpcRail, MockFiberRail } from './fiber.mjs'

const PORT = Number(process.env.PORT ?? 8787)
const PUBLIC_URL = process.env.HELD_PUBLIC_URL ?? 'http://localhost:5173'
const API_KEY = process.env.HELD_API_KEY ?? 'held_demo_key'
const API_KEYS = new Set([
  API_KEY,
  ...(process.env.HELD_API_KEYS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
])
const CREATOR_KEYS = (() => {
  try {
    const parsed = JSON.parse(process.env.HELD_CREATOR_KEYS ?? '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
})()
const WEBHOOK_SECRET = process.env.FIBER_WEBHOOK_SECRET ?? ''
const DATA_PATH = process.env.HELD_DATA_PATH ?? ''
const RATE_LIMIT_PER_MIN = Number(process.env.HELD_RATE_LIMIT_PER_MIN ?? 180)
const SHANNONS_PER_UNIT = Number(process.env.FIBER_SHANNONS_PER_UNIT ?? 100_000_000)
const FIBER_RPC_URL = process.env.FIBER_RPC_URL ?? ''
const PAYER_RPC_URL = process.env.FIBER_PAYER_RPC_URL ?? ''
const DEMO_DAILY_LIMIT_UNITS = Number(process.env.FIBER_DEMO_DAILY_LIMIT_UNITS ?? 150)
const rail = FIBER_RPC_URL
  ? new FiberRpcRail(FIBER_RPC_URL, process.env.FIBER_CURRENCY ?? 'Fibt', SHANNONS_PER_UNIT)
  : new MockFiberRail(PUBLIC_URL)
const isRealFiber = rail.constructor.name === 'FiberRpcRail'
let demoSpend = { day: new Date().toISOString().slice(0, 10), units: 0 }

const creators = new Map()
const charges = new Map()

creators.set('creator_maya', {
  id: 'creator_maya',
  handle: 'maya',
  name: 'Maya Okonkwo',
  platform: 'x',
  platformAccount: 'maya_design',
  price: 15,
  standardPrice: 5,
  windowHours: 24,
  penalty: 3,
  bond: 120,
  kept: 47,
  broken: 1,
  allowlist: ['maya_friend'],
  autoDeliverKnown: true,
})
if (typeof CREATOR_KEYS.creator_maya === 'string') creators.get('creator_maya').apiKey = CREATOR_KEYS.creator_maya

function loadState() {
  if (!DATA_PATH || !existsSync(DATA_PATH)) return
  try {
    const data = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
    if (Array.isArray(data?.creators)) {
      for (const creator of data.creators) {
        if (creator && typeof creator.id === 'string') creators.set(creator.id, creator)
      }
    }
    if (Array.isArray(data?.charges)) {
      for (const charge of data.charges) {
        if (charge && typeof charge.id === 'string') putCharge(charge)
      }
    }
    for (const [creatorId, key] of Object.entries(CREATOR_KEYS)) {
      const creator = creators.get(creatorId)
      if (creator && typeof key === 'string') creator.apiKey = key
    }
    console.log(`[store] loaded ${creators.size} creator(s), ${charges.size} charge(s) from ${DATA_PATH}`)
  } catch (error) {
    console.error(`[store] failed to load ${DATA_PATH}: ${error instanceof Error ? error.message : error}`)
  }
}

function saveState() {
  if (!DATA_PATH) return
  try {
    mkdirSync(dirname(DATA_PATH), { recursive: true })
    const tmp = `${DATA_PATH}.tmp`
    writeFileSync(tmp, JSON.stringify({ creators: [...creators.values()], charges: [...charges.values()] }, null, 2), { mode: 0o600 })
    renameSync(tmp, DATA_PATH)
  } catch (error) {
    console.error(`[store] failed to write ${DATA_PATH}: ${error instanceof Error ? error.message : error}`)
  }
}

function putCharge(charge) {
  charges.set(charge.id, charge)
  saveState()
  return charge
}

function putCreator(creator) {
  creators.set(creator.id, creator)
  saveState()
  return creator
}

loadState()

function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization, x-held-signature',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function tokenFrom(req) {
  const header = req.headers.authorization ?? ''
  return header.startsWith('Bearer ') ? header.slice(7) : ''
}

function keyScope(req) {
  const token = tokenFrom(req)
  if (!token) return null
  if (API_KEYS.has(token)) return '*'
  for (const creator of creators.values()) {
    if (typeof creator.apiKey === 'string' && creator.apiKey === token) return creator.id
  }
  return null
}

function authorized(req) {
  return keyScope(req) !== null
}

function canAct(scope, creatorId) {
  return scope === '*' || scope === creatorId
}

async function body(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (!chunks.length) {
    req.rawBody = ''
    return {}
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  req.rawBody = raw
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function startInvoiceWatcher() {
  if (!isRealFiber) return
  const interval = Number(process.env.FIBER_POLL_MS ?? 2000)
  let busy = false
  setInterval(async () => {
    if (busy) return
    busy = true
    try {
      for (const charge of [...charges.values()]) {
        if (charge.status !== 'paywalled' || !charge.invoiceId) continue
        try {
          const invoice = await rail.getInvoice(charge.invoiceId)
          if (invoice?.status === 'Paid') {
            const creator = creators.get(charge.creatorId)
            if (!creator) continue
            const paid = payCharge(charge, Date.now(), creator.windowHours)
            putCharge(paid)
            console.log(`[fiber] invoice ${charge.invoiceId} Paid -> charge ${charge.id} held`)
          }
        } catch (error) {
          console.error(`[fiber] invoice poll failed for ${charge.invoiceId}: ${error instanceof Error ? error.message : error}`)
        }
      }
    } finally {
      busy = false
    }
  }, interval)
}

function toShannonsHex(units) {
  return `0x${BigInt(Math.round(units * SHANNONS_PER_UNIT)).toString(16)}`
}

async function nodeRpc(url, method, params) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Math.floor(Date.now() % 1_000_000), method, params: params === undefined ? [] : [params] }),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || body.error) {
    throw new Error(`Fiber node ${method} failed: ${JSON.stringify(body.error ?? body)}`)
  }
  return body.result
}

async function waitForPaymentSuccess(url, paymentHash, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs
  let last = null
  while (Date.now() < deadline) {
    const payment = await nodeRpc(url, 'get_payment', { payment_hash: paymentHash }).catch(() => null)
    last = payment
    if (payment?.status === 'Success') return payment
    if (payment?.status === 'Failed') {
      throw new Error(`Fiber payment ${paymentHash} failed: ${payment.failed_error ?? 'unknown'}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(`Timed out waiting for Fiber payment ${paymentHash} (last status: ${last?.status ?? 'unknown'})`)
}

async function createPayerInvoice(units, description) {
  const result = await nodeRpc(PAYER_RPC_URL, 'new_invoice', {
    amount: toShannonsHex(units),
    currency: process.env.FIBER_CURRENCY ?? 'Fibt',
    description,
    expiry: '0xe10',
  })
  if (!result?.invoice_address) throw new Error('Payer node new_invoice returned no invoice_address')
  return result.invoice_address
}

function chargeList(creatorId) {
  return [...charges.values()].filter((charge) => !creatorId || charge.creatorId === creatorId)
}

function findCharge(id) {
  return charges.get(id) ?? null
}

function updateCreator(id, mutator) {
  const creator = creators.get(id)
  if (!creator) return null
  const next = mutator(creator)
  putCreator(next)
  return next
}

const rateBuckets = new Map()
const idempotency = new Map()

function allowRequest(req) {
  if (!Number.isFinite(RATE_LIMIT_PER_MIN) || RATE_LIMIT_PER_MIN <= 0) return true
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'unknown').split(',')[0].trim()
  const now = Date.now()
  const recent = (rateBuckets.get(ip) ?? []).filter((time) => time > now - 60_000)
  if (recent.length >= RATE_LIMIT_PER_MIN) {
    rateBuckets.set(ip, recent)
    return false
  }
  recent.push(now)
  rateBuckets.set(ip, recent)
  if (rateBuckets.size > 5000) {
    for (const [key, times] of rateBuckets) {
      if (!times.some((time) => time > now - 60_000)) rateBuckets.delete(key)
    }
  }
  return true
}

function verifyWebhookSignature(req) {
  if (!WEBHOOK_SECRET) return true
  const signature = String(req.headers['x-held-signature'] ?? '').trim().toLowerCase()
  const expected = createHmac('sha256', WEBHOOK_SECRET).update(req.rawBody ?? '').digest('hex')
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function executeRealRefund(charge, creator, { simulateDeadline = false, refundInvoice } = {}) {
  if (charge.status !== 'held') {
    const error = new Error('This message is not waiting for a reply.')
    error.status = 409
    throw error
  }
  const refundTime = simulateDeadline && charge.deadline ? charge.deadline + 1 : Date.now()
  if (charge.deadline !== undefined && refundTime <= charge.deadline) {
    const error = new Error('The reply window is still open.')
    error.status = 409
    throw error
  }
  const totalUnits = charge.amount + charge.penalty
  let invoice = refundInvoice
  let demoGenerated = false
  if (!invoice) {
    if (!PAYER_RPC_URL) {
      const error = new Error('Provide refundInvoice (a Fiber invoice from the stranger) for the reverse Fiber payment.')
      error.status = 400
      error.code = 'refund_invoice_required'
      throw error
    }
    invoice = await createPayerInvoice(totalUnits, `Held refund: charge ${charge.id}`)
    demoGenerated = true
  }
  const reversePayment = await rail.payInvoice(invoice)
  const reverseHash = reversePayment?.payment_hash
  if (!reverseHash) throw new Error('Refund send_payment returned no payment_hash')
  const settled = await waitForPaymentSuccess(FIBER_RPC_URL, reverseHash)
  const refunded = {
    ...refundCharge(charge, refundTime),
    refundInvoice: invoice,
    refundPaymentHash: reverseHash,
    refundStatus: settled.status,
  }
  putCharge(refunded)
  updateCreator(creator.id, (current) => ({
    ...current,
    bond: bondAfterGhost(current),
    broken: current.broken + 1,
  }))
  return {
    charge: refunded,
    fiberRefund: {
      payment_hash: reverseHash,
      status: settled.status,
      fee: settled.fee ?? null,
      invoice_address: invoice,
      direction: 'creator node -> payer node',
      testnet_demo_refund: demoGenerated,
    },
  }
}

function startDeadlineScheduler() {
  const interval = Number(process.env.HELD_SCHEDULER_MS ?? 15000)
  if (!Number.isFinite(interval) || interval <= 0) return
  let busy = false
  setInterval(async () => {
    if (busy) return
    busy = true
    try {
      const now = Date.now()
      for (const charge of [...charges.values()]) {
        if (charge.status !== 'held' || !charge.deadline || now <= charge.deadline) continue
        const creator = creators.get(charge.creatorId)
        if (!creator) continue
        try {
          if (isRealFiber) {
            if (!charge.refundInvoice && !PAYER_RPC_URL) continue
            const out = await executeRealRefund(charge, creator, { refundInvoice: charge.refundInvoice })
            console.log(`[scheduler] refunded ${charge.id} over Fiber: ${out.fiberRefund.payment_hash}`)
          } else {
            const refunded = refundCharge(charge, now)
            putCharge(refunded)
            updateCreator(creator.id, (current) => ({
              ...current,
              bond: bondAfterGhost(current),
              broken: current.broken + 1,
            }))
            console.log(`[scheduler] refunded ${charge.id}`)
          }
        } catch (error) {
          console.error(`[scheduler] refund failed for ${charge.id}: ${error instanceof Error ? error.message : error}`)
        }
      }
    } finally {
      busy = false
    }
  }, interval)
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    json(res, 204, {})
    return
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  try {
    if (path.startsWith('/v1/') && !allowRequest(req)) {
      json(res, 429, { error: 'rate_limited', message: 'Too many requests. Try again in a minute.' })
      return
    }
    if (req.method === 'GET' && path === '/health') {
      json(res, 200, { ok: true, rail: rail.constructor.name, creatorNode: Boolean(FIBER_RPC_URL), payerNode: Boolean(PAYER_RPC_URL), currency: process.env.FIBER_CURRENCY ?? 'Fibt', creators: creators.size, charges: charges.size })
      return
    }

    // Public checkout lookup for the payment page.
    const payMatch = path.match(/^\/v1\/pay\/([^/]+)$/)
    if (req.method === 'GET' && payMatch) {
      const charge = findCharge(payMatch[1])
      if (!charge) {
        json(res, 404, { error: 'charge_not_found' })
        return
      }
      const creator = creators.get(charge.creatorId)
      json(res, 200, {
        id: charge.id,
        status: charge.status,
        amount: charge.amount,
        penalty: charge.penalty,
        creator: creator ? { id: creator.id, name: creator.name, handle: creator.handle } : null,
        paymentUrl: charge.paymentUrl,
        invoiceId: charge.invoiceId,
        invoiceAddress: charge.invoiceAddress ?? null,
      })
      return
    }

    // Public checkout. On the mock rail this marks the mock invoice paid. On the
    // real Fiber rail a payer node may be configured for testnet demos: it pays
    // the Fiber invoice with send_payment and the charge is settled only after
    // the receiver node reports Paid.
    const publicPayMatch = path.match(/^\/v1\/pay\/([^/]+)\/pay$/)
    if (req.method === 'POST' && publicPayMatch) {
      if (isRealFiber) {
        if (!PAYER_RPC_URL) {
          json(res, 409, {
            error: 'demo_checkout_disabled',
            message: 'Real Fiber rail active: pay the Fiber invoice; settlement is detected by the gateway.',
          })
          return
        }
        const charge = findCharge(publicPayMatch[1])
        if (!charge) {
          json(res, 404, { error: 'charge_not_found' })
          return
        }
        if (charge.status !== 'paywalled') {
          json(res, 409, { error: 'charge_not_payable', status: charge.status })
          return
        }
        const today = new Date().toISOString().slice(0, 10)
        if (demoSpend.day !== today) demoSpend = { day: today, units: 0 }
        if (demoSpend.units + charge.amount > DEMO_DAILY_LIMIT_UNITS) {
          json(res, 429, {
            error: 'demo_limit_reached',
            message: `Testnet demo payer daily limit reached (${DEMO_DAILY_LIMIT_UNITS} CKB). Create a Fiber invoice from your own wallet to pay.`,
          })
          return
        }
        const payment = await nodeRpc(PAYER_RPC_URL, 'send_payment', { invoice: charge.invoiceAddress })
        const paymentHash = payment?.payment_hash
        if (!paymentHash) throw new Error('Payer node send_payment returned no payment_hash')
        const settled = await waitForPaymentSuccess(PAYER_RPC_URL, paymentHash)
        let invoice = null
        for (let i = 0; i < 20; i += 1) {
          invoice = await rail.getInvoice(charge.invoiceId).catch(() => null)
          if (invoice?.status === 'Paid') break
          await new Promise((resolve) => setTimeout(resolve, 400))
        }
        if (invoice?.status !== 'Paid') {
          json(res, 502, { error: 'fiber_not_settled', invoiceStatus: invoice?.status ?? 'unknown' })
          return
        }
        let current = findCharge(charge.id)
        if (current && current.status === 'paywalled') {
          const creator = creators.get(current.creatorId)
          const paid = payCharge(current, Date.now(), creator?.windowHours ?? 24)
          putCharge(paid)
          current = paid
        }
        demoSpend.units += charge.amount
        json(res, 200, {
          charge: current,
          fiber: {
            payment_hash: paymentHash,
            status: settled.status,
            fee: settled.fee ?? null,
            invoice_address: charge.invoiceAddress,
            rail: 'Fiber testnet (Fibt) · demo payer node',
          },
        })
        return
      }
      const charge = findCharge(publicPayMatch[1])
      if (!charge) {
        json(res, 404, { error: 'charge_not_found' })
        return
      }
      if (charge.status !== 'paywalled') {
        json(res, 409, { error: 'charge_not_payable', status: charge.status })
        return
      }
      const creator = creators.get(charge.creatorId)
      if (!creator) {
        json(res, 409, { error: 'creator_missing' })
        return
      }
      const paid = payCharge(charge, Date.now(), creator.windowHours)
      putCharge(paid)
      if (paid.invoiceId) await rail.settleInvoice(paid.invoiceId).catch(() => null)
      json(res, 200, { charge: paid })
      return
    }

    if (path === '/v1/webhooks/fiber' && req.method === 'POST') {
      const payload = await body(req)
      if (!payload) {
        json(res, 400, { error: 'invalid_json' })
        return
      }
      if (!verifyWebhookSignature(req)) {
        json(res, 401, { error: 'invalid_signature' })
        return
      }
      const charge = [...charges.values()].find((item) => item.invoiceId === payload.invoiceId)
      if (!charge) {
        json(res, 404, { error: 'charge_not_found' })
        return
      }
      if (payload.status === 'Paid' && charge.status === 'paywalled') {
        const creator = creators.get(charge.creatorId)
        const paid = payCharge(charge, Date.now(), creator?.windowHours ?? 24)
        putCharge(paid)
        json(res, 200, { ok: true, charge: paid })
      } else {
        json(res, 200, { ok: true, ignored: true, status: charge.status })
      }
      return
    }

    if (!authorized(req)) {
      json(res, 401, { error: 'unauthorized', hint: 'Authorization: Bearer held_demo_key' })
      return
    }
    const scope = keyScope(req)

    if (req.method === 'GET' && path === '/v1/charges') {
      const requested = url.searchParams.get('creatorId')
      if (scope !== '*' && requested && requested !== scope) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const creatorId = scope === '*' ? requested : scope
      json(res, 200, { charges: chargeList(creatorId) })
      return
    }

    if (req.method === 'GET' && path === '/v1/creators') {
      const list = scope === '*' ? [...creators.values()] : [creators.get(scope)].filter(Boolean)
      json(res, 200, { creators: list })
      return
    }

    const creatorMatch = path.match(/^\/v1\/creators\/([^/]+)$/)
    if (req.method === 'GET' && creatorMatch) {
      if (!canAct(scope, creatorMatch[1])) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const creator = creators.get(creatorMatch[1])
      if (!creator) {
        json(res, 404, { error: 'creator_not_found' })
        return
      }
      json(res, 200, { creator })
      return
    }

    if (req.method === 'PUT' && creatorMatch) {
      if (!canAct(scope, creatorMatch[1])) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const payload = await body(req)
      if (!payload) {
        json(res, 400, { error: 'invalid_json' })
        return
      }
      const creator = updateCreator(creatorMatch[1], (current) => ({
        ...current,
        ...(typeof payload.price === 'number' ? { price: payload.price } : {}),
        ...(typeof payload.standardPrice === 'number' ? { standardPrice: payload.standardPrice } : {}),
        ...(typeof payload.windowHours === 'number' ? { windowHours: payload.windowHours } : {}),
        ...(typeof payload.penalty === 'number' ? { penalty: payload.penalty } : {}),
        ...(typeof payload.bond === 'number' ? { bond: payload.bond } : {}),
        ...(Array.isArray(payload.allowlist)
          ? { allowlist: payload.allowlist.filter((value) => typeof value === 'string') }
          : {}),
        ...(typeof payload.autoDeliverKnown === 'boolean'
          ? { autoDeliverKnown: payload.autoDeliverKnown }
          : {}),
      }))
      if (!creator) {
        json(res, 404, { error: 'creator_not_found' })
        return
      }
      json(res, 200, { creator })
      return
    }

    if (req.method === 'POST' && path === '/v1/inbound') {
      const idemKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : ''
      if (idemKey && idempotency.has(idemKey)) {
        const cached = idempotency.get(idemKey)
        json(res, cached.status, cached.body)
        return
      }
      const payload = await body(req)
      if (!payload) {
        json(res, 400, { error: 'invalid_json' })
        return
      }
      if (!canAct(scope, payload.creatorId)) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const creator = creators.get(payload.creatorId)
      if (!creator) {
        json(res, 404, { error: 'creator_not_found' })
        return
      }
      const result = inbound(creator, payload, chargeList(creator.id), Date.now())
      let charge = result.charge ?? null
      if (charge && result.action === 'paywall') {
        const invoice = await rail.createInvoice({
          amount: charge.amount,
          description: `Held: ${creator.name} guaranteed reply`,
        })
        charge = attachInvoice(
          charge,
          invoice.invoiceId,
          `${PUBLIC_URL}/#/pay/${charge.id}`,
          invoice.invoiceAddress,
        )
      }
      if (charge && typeof payload.refundInvoice === 'string') {
        charge = { ...charge, refundInvoice: payload.refundInvoice }
      }
      if (charge) putCharge(charge)
      const responseBody = { action: result.action, reply: result.reply, charge }
      if (idemKey) {
        if (idempotency.size > 1000) idempotency.delete(idempotency.keys().next().value)
        idempotency.set(idemKey, { status: 200, body: responseBody })
      }
      json(res, 200, responseBody)
      return
    }

    const chargeMatch = path.match(/^\/v1\/charges\/([^/]+)(?:\/(pay|reply|decline|refund))?$/)
    if (chargeMatch) {
      const charge = findCharge(chargeMatch[1])
      if (!charge) {
        json(res, 404, { error: 'charge_not_found' })
        return
      }
      if (!canAct(scope, charge.creatorId)) {
        json(res, 403, { error: 'forbidden' })
        return
      }
      const action = chargeMatch[2]
      const payload = req.method === 'POST' ? await body(req) : {}

      if (req.method === 'GET' && !action) {
        json(res, 200, { charge })
        return
      }

      if (req.method === 'POST' && action === 'pay') {
        if (isRealFiber) {
          json(res, 409, {
            error: 'manual_pay_disabled',
            message: 'Real Fiber rail active: settlement is detected from the Fiber node invoice status.',
          })
          return
        }
        const creator = creators.get(charge.creatorId)
        if (!creator) {
          json(res, 409, { error: 'creator_missing' })
          return
        }
        if (charge.status !== 'paywalled') {
          json(res, 409, { error: 'charge_not_payable', status: charge.status })
          return
        }
        const paid = payCharge(charge, Date.now(), creator.windowHours)
        putCharge(paid)
        if (paid.invoiceId) await rail.settleInvoice(paid.invoiceId).catch(() => null)
        json(res, 200, { charge: paid })
        return
      }

      if (req.method === 'POST' && action === 'reply') {
        const creator = creators.get(charge.creatorId)
        if (!creator) {
          json(res, 409, { error: 'creator_missing' })
          return
        }
        const answered = replyToCharge(charge, payload.text ?? '', Date.now())
        putCharge(answered)
        updateCreator(creator.id, (current) => ({ ...current, kept: current.kept + 1 }))
        json(res, 200, { charge: answered })
        return
      }

      if (req.method === 'POST' && action === 'decline') {
        const declined = declineCharge(charge, Date.now())
        putCharge(declined)
        json(res, 200, { charge: declined })
        return
      }

      if (req.method === 'POST' && action === 'refund') {
        const creator = creators.get(charge.creatorId)
        if (!creator) {
          json(res, 409, { error: 'creator_missing' })
          return
        }
        if (isRealFiber) {
          const simulateDeadline = payload.simulateDeadline === true && Boolean(PAYER_RPC_URL)
          const out = await executeRealRefund(charge, creator, {
            simulateDeadline,
            refundInvoice: typeof payload.refundInvoice === 'string' ? payload.refundInvoice : undefined,
          })
          json(res, 200, out)
          return
        }
        const refunded = refundCharge(charge, Date.now())
        putCharge(refunded)
        updateCreator(creator.id, (current) => ({
          ...current,
          bond: bondAfterGhost(current),
          broken: current.broken + 1,
        }))
        json(res, 200, { charge: refunded })
        return
      }
    }

    json(res, 404, { error: 'not_found', path })
  } catch (error) {
    const status = typeof error?.status === 'number' ? error.status : 400
    json(res, status, {
      error: error?.code ?? 'request_failed',
      message: error instanceof Error ? error.message : String(error),
    })
  }
})

startInvoiceWatcher()
startDeadlineScheduler()

server.listen(PORT, () => {
  console.log(`Held API on http://localhost:${PORT}`)
  console.log(`  rail: ${rail.constructor.name}${isRealFiber ? ` (${FIBER_RPC_URL}, ${process.env.FIBER_CURRENCY ?? 'Fibt'}, ${SHANNONS_PER_UNIT} shannons/unit)` : ''}`)
  console.log(`  auth: Bearer ${API_KEY === 'held_demo_key' ? 'held_demo_key (demo)' : '(env)'} · ${API_KEYS.size} global key(s) · webhook signature ${WEBHOOK_SECRET ? 'on' : 'off'}`)
  console.log(`  store: ${DATA_PATH || 'in-memory'} · rate limit ${RATE_LIMIT_PER_MIN}/min/ip`)
})
