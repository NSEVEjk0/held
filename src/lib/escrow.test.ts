import { describe, expect, it } from 'vitest'
import {
  HOUR,
  bondAfterGhost,
  canGuarantee,
  canRefund,
  canReply,
  createEscrow,
  declineEscrow,
  promiseScore,
  refundEscrow,
  refundTotal,
  replyToEscrow,
  settleIfDue,
} from './escrow'
import type { Creator } from './types'

const creator: Creator = {
  handle: 'maya',
  name: 'Maya Okonkwo',
  tagline: 'Design mentor',
  bio: '',
  hue: 158,
  priceStandard: 5,
  priceGuaranteed: 15,
  windowHours: 24,
  penalty: 3,
  bond: 120,
  kept: 47,
  broken: 1,
  address: 'ckt1qtest',
}

const now = 1_800_000_000_000

function guaranteed(overrides: Partial<Parameters<typeof createEscrow>[1]> = {}) {
  return createEscrow(
    creator,
    {
      fan: 'Ada',
      fanAddress: 'ckt1qfan',
      message: 'Can you review my onboarding flow?',
      tier: 'guaranteed',
      ...overrides,
    },
    now,
  )
}

describe('promise score', () => {
  it('is kept over settled guarantees', () => {
    expect(promiseScore(creator)).toBeCloseTo(47 / 48)
  })

  it('is null when nothing has settled', () => {
    expect(promiseScore({ ...creator, kept: 0, broken: 0 })).toBeNull()
  })
})

describe('creating an escrow', () => {
  it('holds a guaranteed payment with a deadline and a penalty', () => {
    const escrow = guaranteed()
    expect(escrow.status).toBe('held')
    expect(escrow.amount).toBe(15)
    expect(escrow.penalty).toBe(3)
    expect(escrow.deadline).toBe(now + 24 * HOUR)
    expect(refundTotal(escrow)).toBe(18)
  })

  it('charges a standard message immediately, with no guarantee', () => {
    const escrow = createEscrow(
      creator,
      { fan: 'Ada', fanAddress: 'ckt1qfan', message: 'Hello', tier: 'standard' },
      now,
    )
    expect(escrow.status).toBe('paid')
    expect(escrow.penalty).toBe(0)
    expect(escrow.deadline).toBe(now)
  })

  it('rejects an empty message', () => {
    expect(() => guaranteed({ message: '   ' })).toThrow(/Write a message/)
  })

  it('refuses a guarantee the creator cannot back', () => {
    const broke = { ...creator, bond: 1 }
    expect(canGuarantee(broke)).toBe(false)
    expect(() => createEscrow(broke, {
      fan: 'Ada',
      fanAddress: 'ckt1qfan',
      message: 'Hi',
      tier: 'guaranteed',
    }, now)).toThrow(/paused guaranteed/)
  })
})

describe('replying', () => {
  it('settles the escrow and releases the answer', () => {
    const escrow = replyToEscrow(guaranteed(), 'Cut the copy on step one.', now + HOUR)
    expect(escrow.status).toBe('answered')
    expect(escrow.reply).toBe('Cut the copy on step one.')
    expect(escrow.settledAt).toBe(now + HOUR)
  })

  it('refuses a reply after the window closes', () => {
    expect(() => replyToEscrow(guaranteed(), 'Late', now + 25 * HOUR)).toThrow(/window has closed/)
  })

  it('refuses a second reply', () => {
    const answered = replyToEscrow(guaranteed(), 'First', now + HOUR)
    expect(() => replyToEscrow(answered, 'Second', now + 2 * HOUR)).toThrow(/already settled/)
  })

  it('refuses an empty reply', () => {
    expect(() => replyToEscrow(guaranteed(), '  ', now + HOUR)).toThrow(/Write a reply/)
  })

  it('still allows a reply exactly at the deadline', () => {
    const escrow = replyToEscrow(guaranteed(), 'On time', now + 24 * HOUR)
    expect(escrow.status).toBe('answered')
  })
})

describe('refunds', () => {
  it('is not claimable inside the window', () => {
    expect(canRefund(guaranteed(), now + HOUR)).toBe(false)
    expect(() => refundEscrow(guaranteed(), now + HOUR)).toThrow(/still open/)
  })

  it('returns the payment plus the penalty after the deadline', () => {
    const escrow = refundEscrow(guaranteed(), now + 25 * HOUR)
    expect(escrow.status).toBe('refunded')
    expect(refundTotal(escrow)).toBe(18)
  })

  it('cannot be refunded twice', () => {
    const refunded = refundEscrow(guaranteed(), now + 25 * HOUR)
    expect(() => refundEscrow(refunded, now + 26 * HOUR)).toThrow(/already settled/)
  })
})

describe('declining', () => {
  it('closes the escrow without a ghost penalty', () => {
    const escrow = declineEscrow(guaranteed(), now + HOUR)
    expect(escrow.status).toBe('declined')
    expect(escrow.penalty).toBe(3)
  })
})

describe('automatic settlement', () => {
  it('leaves a live escrow alone', () => {
    expect(settleIfDue(guaranteed(), now + HOUR)).toBeNull()
    expect(canReply(guaranteed(), now + HOUR)).toBe(true)
  })

  it('settles an expired escrow once', () => {
    const settled = settleIfDue(guaranteed(), now + 25 * HOUR)
    expect(settled?.status).toBe('refunded')
    expect(settleIfDue(settled!, now + 26 * HOUR)).toBeNull()
  })

  it('never touches a standard payment', () => {
    const paid = createEscrow(
      creator,
      { fan: 'Ada', fanAddress: 'ckt1qfan', message: 'Hi', tier: 'standard' },
      now,
    )
    expect(settleIfDue(paid, now + 100 * HOUR)).toBeNull()
  })
})

describe('bond', () => {
  it('covers the penalty and never goes negative', () => {
    expect(bondAfterGhost(creator)).toBe(117)
    expect(bondAfterGhost({ ...creator, bond: 2 })).toBe(0)
  })
})
