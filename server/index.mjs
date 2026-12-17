/**
 * Held gateway API. A reference Node server for the plugin and the hosted
 * simulator. State is in memory; swap `Store` for a database in production.
 *
 * Run: npm run api
 * Auth: Authorization: Bearer held_demo_key
 */
import http from 'node:http'
import { randomUUID } from 'node:crypto'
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
const SHANNONS_PER_UNIT = Number(process.env.FIBER_SHANNONS_PER_UNIT ?? 100_000_000)
const rail = process.env.FIBER_RPC_URL
  ? new FiberRpcRail(process.env.FIBER_RPC_URL, process.env.FIBER_CURRENCY ?? 'Fibt', SHANNONS_PER_UNIT)
  : new MockFiberRail(PUBLIC_URL)
const isRealFiber = rail.constructor.name === 'FiberRpcRail'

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

function authorized(req) {
  const header = req.headers.authorization ?? ''
  return header === `Bearer ${API_KEY}`
}

async function body(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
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
            charges.set(paid.id, paid)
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
  creators.set(id, next)
  return next
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    json(res, 204, {})
    return
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  try {
    if (req.method === 'GET' && path === '/health') {
      json(res, 200, { ok: true, rail: rail.constructor.name, creators: creators.size, charges: charges.size })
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

    // Public demo checkout. In production this is the Fiber invoice settlement
    // webhook, not a button; the mock rail needs a way to mark the invoice Paid.
    const publicPayMatch = path.match(/^\/v1\/pay\/([^/]+)\/pay$/)
    if (req.method === 'POST' && publicPayMatch) {
      if (isRealFiber) {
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
      const creator = creators.get(charge.creatorId)
      if (!creator) {
        json(res, 409, { error: 'creator_missing' })
        return
      }
      const paid = payCharge(charge, Date.now(), creator.windowHours)
      charges.set(paid.id, paid)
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
      const charge = [...charges.values()].find((item) => item.invoiceId === payload.invoiceId)
      if (!charge) {
        json(res, 404, { error: 'charge_not_found' })
        return
      }
      if (payload.status === 'Paid' && charge.status === 'paywalled') {
        const creator = creators.get(charge.creatorId)
        const paid = payCharge(charge, Date.now(), creator?.windowHours ?? 24)
        charges.set(paid.id, paid)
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

    if (req.method === 'GET' && path === '/v1/charges') {
      const creatorId = url.searchParams.get('creatorId')
      json(res, 200, { charges: chargeList(creatorId) })
      return
    }

    if (req.method === 'GET' && path === '/v1/creators') {
      json(res, 200, { creators: [...creators.values()] })
      return
    }

    const creatorMatch = path.match(/^\/v1\/creators\/([^/]+)$/)
    if (req.method === 'GET' && creatorMatch) {
      const creator = creators.get(creatorMatch[1])
      if (!creator) {
        json(res, 404, { error: 'creator_not_found' })
        return
      }
      json(res, 200, { creator })
      return
    }

    if (req.method === 'PUT' && creatorMatch) {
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
      const payload = await body(req)
      if (!payload) {
        json(res, 400, { error: 'invalid_json' })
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
      if (charge) charges.set(charge.id, charge)
      json(res, 200, { action: result.action, reply: result.reply, charge })
      return
    }

    const chargeMatch = path.match(/^\/v1\/charges\/([^/]+)(?:\/(pay|reply|decline|refund))?$/)
    if (chargeMatch) {
      const charge = findCharge(chargeMatch[1])
      if (!charge) {
        json(res, 404, { error: 'charge_not_found' })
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
        charges.set(paid.id, paid)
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
        charges.set(answered.id, answered)
        updateCreator(creator.id, (current) => ({ ...current, kept: current.kept + 1 }))
        json(res, 200, { charge: answered })
        return
      }

      if (req.method === 'POST' && action === 'decline') {
        const declined = declineCharge(charge, Date.now())
        charges.set(declined.id, declined)
        json(res, 200, { charge: declined })
        return
      }

      if (req.method === 'POST' && action === 'refund') {
        const creator = creators.get(charge.creatorId)
        if (!creator) {
          json(res, 409, { error: 'creator_missing' })
          return
        }
        const refunded = refundCharge(charge, Date.now())
        charges.set(refunded.id, refunded)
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
    json(res, 400, { error: 'request_failed', message: error instanceof Error ? error.message : String(error) })
  }
})

startInvoiceWatcher()

server.listen(PORT, () => {
  console.log(`Held API on http://localhost:${PORT}`)
  console.log(`  rail: ${rail.constructor.name}${isRealFiber ? ` (${process.env.FIBER_RPC_URL}, ${process.env.FIBER_CURRENCY ?? 'Fibt'}, ${SHANNONS_PER_UNIT} shannons/unit)` : ''}`)
  console.log(`  auth: Bearer ${API_KEY === 'held_demo_key' ? 'held_demo_key (demo)' : '(env)'}`)
})
