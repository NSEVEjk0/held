import type { Creator, Escrow, Tier } from './types'

export const HOUR = 3_600_000

export function promiseScore(creator: Creator): number | null {
  const total = creator.kept + creator.broken
  if (total === 0) return null
  return creator.kept / total
}

export function refundTotal(escrow: Escrow): number {
  return escrow.amount + escrow.penalty
}

export function canGuarantee(creator: Creator): boolean {
  return creator.bond >= creator.penalty
}

export function canReply(escrow: Escrow, now: number): boolean {
  return escrow.status === 'held' && now <= escrow.deadline
}

export function canRefund(escrow: Escrow, now: number): boolean {
  return escrow.status === 'held' && now > escrow.deadline
}

export function canDecline(escrow: Escrow): boolean {
  return escrow.status === 'held'
}

export interface CreateInput {
  fan: string
  fanAddress: string
  message: string
  tier: Tier
  id?: string
}

export function createEscrow(
  creator: Creator,
  input: CreateInput,
  now: number,
): Escrow {
  const message = input.message.trim()
  if (!message) throw new Error('Write a message first.')
  if (message.length > 1200) throw new Error('Messages are capped at 1,200 characters.')

  const guaranteed = input.tier === 'guaranteed'
  if (guaranteed && !canGuarantee(creator)) {
    throw new Error('This creator has paused guaranteed messages.')
  }

  const amount = guaranteed ? creator.priceGuaranteed : creator.priceStandard
  return {
    id: input.id ?? `esc_${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    creator: creator.handle,
    fan: input.fan.trim() || 'Anonymous',
    fanAddress: input.fanAddress,
    message,
    tier: input.tier,
    amount,
    penalty: guaranteed ? creator.penalty : 0,
    createdAt: now,
    deadline: guaranteed ? now + creator.windowHours * HOUR : now,
    status: guaranteed ? 'held' : 'paid',
  }
}

export function replyToEscrow(escrow: Escrow, text: string, now: number): Escrow {
  if (escrow.status !== 'held') throw new Error('This message is already settled.')
  if (now > escrow.deadline) throw new Error('The reply window has closed.')
  const reply = text.trim()
  if (!reply) throw new Error('Write a reply first.')
  if (reply.length > 4000) throw new Error('Replies are capped at 4,000 characters.')
  return {
    ...escrow,
    status: 'answered',
    reply,
    repliedAt: now,
    settledAt: now,
  }
}

export function declineEscrow(escrow: Escrow, now: number): Escrow {
  if (escrow.status !== 'held') throw new Error('This message is already settled.')
  return { ...escrow, status: 'declined', settledAt: now }
}

export function refundEscrow(escrow: Escrow, now: number): Escrow {
  if (escrow.status !== 'held') throw new Error('This message is already settled.')
  if (now <= escrow.deadline) throw new Error('The reply window is still open.')
  return { ...escrow, status: 'refunded', settledAt: now }
}

/** Returns a settled copy when a held guarantee has passed its deadline. */
export function settleIfDue(escrow: Escrow, now: number): Escrow | null {
  if (escrow.status !== 'held' || now <= escrow.deadline) return null
  return refundEscrow(escrow, now)
}

export function bondAfterGhost(creator: Creator): number {
  return Math.max(0, Math.round((creator.bond - creator.penalty) * 100) / 100)
}
