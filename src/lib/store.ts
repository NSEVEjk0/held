import { useSyncExternalStore } from 'react'
import {
  HOUR,
  createEscrow,
  declineEscrow,
  refundEscrow,
  replyToEscrow,
  settleIfDue,
} from './escrow'
import type { Creator, Escrow, Session, Tier } from './types'

const STORAGE_KEY = 'held.state.v1'
const CHANNEL_NAME = 'held.sync'

export interface State {
  creators: Creator[]
  escrows: Escrow[]
  session: Session
  clockOffset: number
}

function randomAddress(): string {
  const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
  let out = 'ckt1q'
  for (let i = 0; i < 38; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return out
}

function seed(): State {
  const now = Date.now()
  const creators: Creator[] = [
    {
      handle: 'maya',
      name: 'Maya Okonkwo',
      tagline: 'Product design mentor · 1:1 feedback',
      bio: 'Fifteen years shipping consumer products. I answer design questions with specifics, not vibes. Guaranteed replies within a day or your money back.',
      hue: 158,
      priceStandard: 5,
      priceGuaranteed: 15,
      windowHours: 24,
      penalty: 3,
      bond: 120,
      kept: 47,
      broken: 1,
      address: 'ckt1q9maya0v7f3x2k8r5t1p6w4n0s8d2h7j4c6b1g9l',
    },
    {
      handle: 'rex',
      name: 'Rex Calder',
      tagline: 'Strength coach · programming and form checks',
      bio: 'Powerlifting coach. Send a video or a program and I will tell you what to fix. If I do not get back to you inside 12 hours, you keep your money.',
      hue: 22,
      priceStandard: 4,
      priceGuaranteed: 10,
      windowHours: 12,
      penalty: 2,
      bond: 64,
      kept: 32,
      broken: 3,
      address: 'ckt1q8rex4t2y6u1i9o3p5a7s0d2f4g6h8j1k3l5z7x',
    },
    {
      handle: 'juno',
      name: 'Juno Park',
      tagline: 'Illustrator · commissions and portfolio reviews',
      bio: 'I draw for a living and I review portfolios for people trying to do the same. Two-day window, refundable if I go quiet.',
      hue: 268,
      priceStandard: 3,
      priceGuaranteed: 8,
      windowHours: 48,
      penalty: 2,
      bond: 40,
      kept: 18,
      broken: 0,
      address: 'ckt1q7juno2r4e6w8q0t2y4u6i8o0p2a4s6d8f0g2h4j',
    },
    {
      handle: 'lena',
      name: 'Lena Ortiz',
      tagline: 'Indie musician · mixing notes and collabs',
      bio: 'Mixing engineer and touring player. Send a rough mix, get honest notes. Guaranteed tier if you need it by tomorrow.',
      hue: 340,
      priceStandard: 5,
      priceGuaranteed: 12,
      windowHours: 24,
      penalty: 2,
      bond: 80,
      kept: 64,
      broken: 2,
      address: 'ckt1q6lena8v0b2n4m6q8w0e2r4t6y8u0i2o4p6a8s0d',
    },
    {
      handle: 'sol',
      name: 'Sol Adeyemi',
      tagline: 'Founder office hours · go-to-market',
      bio: 'Two exits, one failure. I will read your deck and tell you what a customer would say. 72-hour guaranteed reply.',
      hue: 205,
      priceStandard: 15,
      priceGuaranteed: 40,
      windowHours: 72,
      penalty: 8,
      bond: 200,
      kept: 12,
      broken: 0,
      address: 'ckt1q5sol1a3d5f7h9k1m3n5p7r9t1v3x5z7b9c1e3g5i',
    },
  ]

  const escrows: Escrow[] = [
    {
      id: 'esc_maya_held',
      creator: 'maya',
      fan: 'Ada N.',
      fanAddress: 'ckt1qfan0a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r',
      message:
        'I am redesigning onboarding for a budgeting app. We get 41% completion on step one and I think the copy is doing too much. Would you look at the flow and tell me what you would cut first?',
      tier: 'guaranteed',
      amount: 15,
      penalty: 3,
      createdAt: now - 2 * HOUR,
      deadline: now + 22 * HOUR,
      status: 'held',
    },
    {
      id: 'esc_rex_answered',
      creator: 'rex',
      fan: 'Tom R.',
      fanAddress: 'ckt1qfan1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s',
      message:
        'Squat keeps drifting forward at the bottom. Here is my last set from the side. Is it ankle mobility or just bracing?',
      tier: 'guaranteed',
      amount: 10,
      penalty: 2,
      createdAt: now - 30 * HOUR,
      deadline: now - 18 * HOUR,
      status: 'answered',
      reply:
        'Ankle, most likely. Your heels lift before your chest drops. Try a two-inch plate under each heel for two weeks and film the same angle. If the drift stays, it is bracing, not mobility.',
      repliedAt: now - 20 * HOUR,
      settledAt: now - 20 * HOUR,
    },
    {
      id: 'esc_juno_refunded',
      creator: 'juno',
      fan: 'Priya S.',
      fanAddress: 'ckt1qfan2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t',
      message:
        'Portfolio review please. I have twelve pieces, mostly editorial, and I am applying to studios next month.',
      tier: 'guaranteed',
      amount: 8,
      penalty: 2,
      createdAt: now - 60 * HOUR,
      deadline: now - 12 * HOUR,
      status: 'refunded',
      settledAt: now - 12 * HOUR,
    },
    {
      id: 'esc_lena_paid',
      creator: 'lena',
      fan: 'You',
      fanAddress: 'ckt1qfan3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u',
      message: 'Sent the rough mix of the third track. Curious if the low end is muddy on your monitors.',
      tier: 'standard',
      amount: 5,
      penalty: 0,
      createdAt: now - 6 * HOUR,
      deadline: now - 6 * HOUR,
      status: 'paid',
    },
  ]

  return {
    creators,
    escrows,
    session: { name: 'You', address: randomAddress() },
    clockOffset: 0,
  }
}

function nowOf(state: State): number {
  return Date.now() + state.clockOffset
}

function applyDue(state: State): State {
  const now = nowOf(state)
  const ghosts: Escrow[] = []
  const escrows = state.escrows.map((escrow) => {
    const settled = settleIfDue(escrow, now)
    if (settled) {
      ghosts.push(settled)
      return settled
    }
    return escrow
  })
  if (ghosts.length === 0) return state

  const creators = state.creators.map((creator) => {
    const mine = ghosts.filter((escrow) => escrow.creator === creator.handle)
    if (mine.length === 0) return creator
    const penalty = mine.reduce((sum, escrow) => sum + escrow.penalty, 0)
    return {
      ...creator,
      bond: Math.max(0, Math.round((creator.bond - penalty) * 100) / 100),
      broken: creator.broken + mine.length,
    }
  })
  return { ...state, creators, escrows }
}

function load(): State | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as State
    if (!parsed?.creators?.length || !parsed?.escrows || !parsed?.session) return null
    return parsed
  } catch {
    return null
  }
}

let state: State = applyDue(load() ?? seed())
const listeners = new Set<() => void>()
let channel: BroadcastChannel | null = null

if (typeof BroadcastChannel !== 'undefined') {
  channel = new BroadcastChannel(CHANNEL_NAME)
  channel.onmessage = () => {
    const fresh = load()
    if (fresh) {
      state = applyDue(fresh)
      listeners.forEach((listener) => listener())
    }
  }
}

function persist(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Private mode or blocked storage: keep the in-memory state.
  }
}

function emit(): void {
  persist()
  listeners.forEach((listener) => listener())
  channel?.postMessage('sync')
}

function commit(next: State): void {
  state = next
  emit()
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSnapshot(): State {
  return state
}

export function useHeld(): State {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function nowMs(): number {
  return nowOf(state)
}

export function sendDM(handle: string, message: string, tier: Tier): Escrow {
  const creator = state.creators.find((item) => item.handle === handle)
  if (!creator) throw new Error('Creator not found.')
  const escrow = createEscrow(
    creator,
    {
      fan: state.session.name,
      fanAddress: state.session.address,
      message,
      tier,
    },
    nowOf(state),
  )
  commit({ ...state, escrows: [escrow, ...state.escrows] })
  return escrow
}

export function replyTo(id: string, text: string): void {
  const escrow = state.escrows.find((item) => item.id === id)
  if (!escrow) throw new Error('Message not found.')
  const updated = replyToEscrow(escrow, text, nowOf(state))
  const creators = state.creators.map((creator) =>
    creator.handle === updated.creator ? { ...creator, kept: creator.kept + 1 } : creator,
  )
  commit({
    ...state,
    creators,
    escrows: state.escrows.map((item) => (item.id === id ? updated : item)),
  })
}

export function decline(id: string): void {
  const escrow = state.escrows.find((item) => item.id === id)
  if (!escrow) throw new Error('Message not found.')
  const updated = declineEscrow(escrow, nowOf(state))
  commit({
    ...state,
    escrows: state.escrows.map((item) => (item.id === id ? updated : item)),
  })
}

export function refundNow(id: string): void {
  const escrow = state.escrows.find((item) => item.id === id)
  if (!escrow) throw new Error('Message not found.')
  const updated = refundEscrow(escrow, nowOf(state))
  const creators = state.creators.map((creator) =>
    creator.handle === updated.creator
      ? {
          ...creator,
          bond: Math.max(0, Math.round((creator.bond - updated.penalty) * 100) / 100),
          broken: creator.broken + 1,
        }
      : creator,
  )
  commit({
    ...state,
    creators,
    escrows: state.escrows.map((item) => (item.id === id ? updated : item)),
  })
}

export function advanceClock(ms: number): void {
  const next = applyDue({ ...state, clockOffset: state.clockOffset + ms })
  commit(next)
}

export function connect(name: string): void {
  commit({ ...state, session: { name: name.trim() || 'You', address: state.session.address } })
}

export function resetDemo(): void {
  state = applyDue(seed())
  emit()
}

export function tick(): void {
  const next = applyDue(state)
  if (next !== state) commit(next)
}
