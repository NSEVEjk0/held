/**
 * Held gateway: the pure state machine that sits between a creator's DMs and
 * strangers. A stranger's message is not delivered until the paywall settles.
 * The browser extension and the API both use these transitions.
 */

export type Platform = 'x' | 'instagram' | 'telegram' | 'generic'
export type GatewayStatus = 'paywalled' | 'held' | 'answered' | 'refunded' | 'declined' | 'delivered'
export type Tier = 'guaranteed' | 'standard'

export interface CreatorPolicy {
  id: string
  handle: string
  name: string
  platform: Platform
  platformAccount: string
  price: number
  standardPrice: number
  windowHours: number
  penalty: number
  bond: number
  kept: number
  broken: number
  allowlist: string[]
  autoDeliverKnown: boolean
}

export interface GatewayCharge {
  id: string
  creatorId: string
  platform: Platform
  threadId: string
  senderId: string
  senderHandle: string
  message: string
  status: GatewayStatus
  tier: Tier
  amount: number
  penalty: number
  invoiceId?: string
  invoiceAddress?: string
  refundInvoice?: string
  refundPaymentHash?: string
  refundStatus?: string
  paymentUrl?: string
  createdAt: number
  paidAt?: number
  deadline?: number
  repliedAt?: number
  reply?: string
  settledAt?: number
  delivered: boolean
}

export interface InboundInput {
  platform: Platform
  creatorId: string
  threadId: string
  senderId: string
  senderHandle: string
  message: string
  tier?: Tier
}

export interface InboundResult {
  action: 'delivered' | 'paywall' | 'blocked'
  charge?: GatewayCharge
  reply: string
}

export const HOUR = 3_600_000

export function promiseScore(creator: CreatorPolicy): number | null {
  const total = creator.kept + creator.broken
  return total === 0 ? null : creator.kept / total
}

export function refundTotal(charge: GatewayCharge): number {
  return charge.amount + charge.penalty
}

export function isAllowed(creator: CreatorPolicy, senderId: string, senderHandle: string): boolean {
  const keys = creator.allowlist.map((entry) => entry.toLowerCase())
  return keys.includes(senderId.toLowerCase()) || keys.includes(senderHandle.toLowerCase())
}

export function canGuarantee(creator: CreatorPolicy): boolean {
  return creator.bond >= creator.penalty
}

export function inbound(
  creator: CreatorPolicy,
  input: InboundInput,
  charges: GatewayCharge[],
  now: number,
): InboundResult {
  const message = input.message.trim()
  if (!message) return { action: 'blocked', reply: 'Nothing to deliver.' }
  if (message.length > 1200) return { action: 'blocked', reply: 'Messages are capped at 1,200 characters.' }

  if (isAllowed(creator, input.senderId, input.senderHandle)) {
    return { action: 'delivered', reply: 'Allowed contact — delivered without a paywall.' }
  }

  if (creator.autoDeliverKnown) {
    const paidBefore = charges.some(
      (charge) =>
        charge.creatorId === creator.id &&
        charge.senderId === input.senderId &&
        (charge.status === 'answered' || charge.status === 'held'),
    )
    if (paidBefore) {
      return { action: 'delivered', reply: 'Returning customer — delivered without a new paywall.' }
    }
  }

  const tier: Tier = input.tier ?? 'guaranteed'
  if (tier === 'guaranteed' && !canGuarantee(creator)) {
    return { action: 'blocked', reply: 'Guaranteed messages are paused: the bond is below the penalty.' }
  }

  const charge: GatewayCharge = {
    id: `chg_${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    creatorId: creator.id,
    platform: input.platform,
    threadId: input.threadId,
    senderId: input.senderId,
    senderHandle: input.senderHandle,
    message,
    status: tier === 'standard' ? 'held' : 'paywalled',
    tier,
    amount: tier === 'guaranteed' ? creator.price : creator.standardPrice,
    penalty: tier === 'guaranteed' ? creator.penalty : 0,
    createdAt: now,
    paidAt: tier === 'standard' ? now : undefined,
    deadline: tier === 'standard' ? now : undefined,
    delivered: tier === 'standard',
  }

  if (tier === 'standard') {
    return {
      action: 'delivered',
      charge,
      reply: `Standard message paid — ${formatMoney(charge.amount)}.`,
    }
  }

  return {
    action: 'paywall',
    charge,
    reply: `${creator.name} charges ${formatMoney(charge.amount)} for a guaranteed reply. Pay to deliver this message.`,
  }
}

export function attachInvoice(
  charge: GatewayCharge,
  invoiceId: string,
  paymentUrl: string,
  invoiceAddress?: string,
): GatewayCharge {
  return { ...charge, invoiceId, paymentUrl, ...(invoiceAddress ? { invoiceAddress } : {}) }
}

export function payCharge(charge: GatewayCharge, now: number, windowHours: number): GatewayCharge {
  if (charge.status !== 'paywalled') throw new Error('This charge is not waiting for payment.')
  return {
    ...charge,
    status: 'held',
    paidAt: now,
    deadline: now + windowHours * HOUR,
    delivered: true,
  }
}

export function replyToCharge(charge: GatewayCharge, text: string, now: number): GatewayCharge {
  if (charge.status !== 'held') throw new Error('This message is not waiting for a reply.')
  if (charge.deadline !== undefined && now > charge.deadline) throw new Error('The reply window has closed.')
  const reply = text.trim()
  if (!reply) throw new Error('Write a reply first.')
  if (reply.length > 4000) throw new Error('Replies are capped at 4,000 characters.')
  return { ...charge, status: 'answered', reply, repliedAt: now, settledAt: now, delivered: true }
}

export function declineCharge(charge: GatewayCharge, now: number): GatewayCharge {
  if (charge.status !== 'held') throw new Error('This message is not waiting for a reply.')
  return { ...charge, status: 'declined', settledAt: now }
}

export function refundCharge(charge: GatewayCharge, now: number): GatewayCharge {
  if (charge.status !== 'held') throw new Error('This message is not waiting for a reply.')
  if (charge.deadline !== undefined && now <= charge.deadline) throw new Error('The reply window is still open.')
  return { ...charge, status: 'refunded', settledAt: now }
}

export function settleIfDue(charge: GatewayCharge, now: number): GatewayCharge | null {
  if (charge.status !== 'held' || charge.deadline === undefined || now <= charge.deadline) return null
  return refundCharge(charge, now)
}

export function bondAfterGhost(creator: CreatorPolicy): number {
  return Math.max(0, Math.round((creator.bond - creator.penalty) * 100) / 100)
}

function formatMoney(amount: number): string {
  return `$${amount.toFixed(amount % 1 === 0 ? 0 : 2)}`
}
