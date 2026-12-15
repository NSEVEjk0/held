import { describe, expect, it } from 'vitest'
import {
  HOUR,
  attachInvoice,
  bondAfterGhost,
  canGuarantee,
  declineCharge,
  inbound,
  payCharge,
  promiseScore,
  refundCharge,
  refundTotal,
  replyToCharge,
  settleIfDue,
} from './gateway'
import type { CreatorPolicy, GatewayCharge } from './gateway'

const creator: CreatorPolicy = {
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
}

const now = 1_800_000_000_000

function open(tier: 'guaranteed' | 'standard' = 'guaranteed') {
  return inbound(
    creator,
    {
      platform: 'x',
      creatorId: creator.id,
      threadId: 'thread_1',
      senderId: 'stranger_1',
      senderHandle: 'stranger',
      message: 'Can you review my portfolio?',
      tier,
    },
    [],
    now,
  )
}

describe('stranger DMs', () => {
  it('paywalls a stranger instead of delivering the message', () => {
    const result = open()
    expect(result.action).toBe('paywall')
    expect(result.charge?.status).toBe('paywalled')
    expect(result.charge?.delivered).toBe(false)
    expect(result.charge?.amount).toBe(15)
    expect(result.charge?.penalty).toBe(3)
    expect(result.reply).toContain('$15')
  })

  it('delivers an allowlisted contact without a paywall', () => {
    const result = inbound(
      creator,
      {
        platform: 'x',
        creatorId: creator.id,
        threadId: 'thread_friend',
        senderId: 'stranger_x',
        senderHandle: 'maya_friend',
        message: 'Hi Maya',
      },
      [],
      now,
    )
    expect(result.action).toBe('delivered')
    expect(result.charge).toBeUndefined()
  })

  it('delivers a returning customer without a new paywall', () => {
    const first = open()
    const paid = payCharge(first.charge as GatewayCharge, now, creator.windowHours)
    const second = inbound(
      creator,
      {
        platform: 'x',
        creatorId: creator.id,
        threadId: 'thread_1',
        senderId: 'stranger_1',
        senderHandle: 'stranger',
        message: 'One more question',
      },
      [paid],
      now + HOUR,
    )
    expect(second.action).toBe('delivered')
    expect(second.charge).toBeUndefined()
  })

  it('delivers a standard message immediately at the standard price', () => {
    const result = open('standard')
    expect(result.action).toBe('delivered')
    expect(result.charge?.status).toBe('held')
    expect(result.charge?.amount).toBe(5)
    expect(result.charge?.penalty).toBe(0)
    expect(result.charge?.delivered).toBe(true)
  })

  it('blocks a guarantee when the bond cannot cover the penalty', () => {
    const poor = { ...creator, bond: 2, penalty: 3 }
    expect(canGuarantee(poor)).toBe(false)
    const result = inbound(
      poor,
      {
        platform: 'x',
        creatorId: poor.id,
        threadId: 'thread_2',
        senderId: 'stranger_2',
        senderHandle: 'stranger2',
        message: 'Hello',
      },
      [],
      now,
    )
    expect(result.action).toBe('blocked')
    expect(result.charge).toBeUndefined()
  })
})

describe('payment and reply', () => {
  it('starts the clock and delivers only after payment', () => {
    const opened = open()
    const charge = opened.charge as GatewayCharge
    expect(charge.delivered).toBe(false)
    const paid = payCharge(charge, now, creator.windowHours)
    expect(paid.status).toBe('held')
    expect(paid.delivered).toBe(true)
    expect(paid.deadline).toBe(now + 24 * HOUR)
    expect(paid.paidAt).toBe(now)
  })

  it('releases on a reply and records the promise as kept', () => {
    const paid = payCharge(open().charge as GatewayCharge, now, creator.windowHours)
    const answered = replyToCharge(paid, 'Send me the portfolio link.', now + HOUR)
    expect(answered.status).toBe('answered')
    expect(answered.reply).toBe('Send me the portfolio link.')
    expect(answered.repliedAt).toBe(now + HOUR)
    expect(answered.delivered).toBe(true)
  })

  it('refuses a reply after the deadline', () => {
    const paid = payCharge(open().charge as GatewayCharge, now, creator.windowHours)
    expect(() => replyToCharge(paid, 'Too late', now + 24 * HOUR + 1)).toThrow()
  })

  it('declines without a penalty', () => {
    const paid = payCharge(open().charge as GatewayCharge, now, creator.windowHours)
    const declined = declineCharge(paid, now + HOUR)
    expect(declined.status).toBe('declined')
    expect(declined.penalty).toBe(3)
  })

  it('refunds and charges the bond when the deadline passes', () => {
    const paid = payCharge(open().charge as GatewayCharge, now, creator.windowHours)
    const due = settleIfDue(paid, now + 24 * HOUR + 1)
    expect(due?.status).toBe('refunded')
    expect(due && refundTotal(due)).toBe(18)
    expect(bondAfterGhost(creator)).toBe(117)
  })

  it('does not refund before the deadline', () => {
    const paid = payCharge(open().charge as GatewayCharge, now, creator.windowHours)
    expect(settleIfDue(paid, now + HOUR)).toBeNull()
    expect(() => refundCharge(paid, now + HOUR)).toThrow()
  })

  it('attaches the Fiber invoice and payment link to the charge', () => {
    const charge = open().charge as GatewayCharge
    const invoiced = attachInvoice(charge, 'inv_123', 'https://held-dm.vercel.app/pay/inv_123')
    expect(invoiced.invoiceId).toBe('inv_123')
    expect(invoiced.paymentUrl).toContain('/pay/inv_123')
  })

  it('computes a promise score from settled guarantees only', () => {
    expect(promiseScore(creator)).toBeCloseTo(47 / 48)
    expect(promiseScore({ ...creator, kept: 0, broken: 0 })).toBeNull()
  })
})
