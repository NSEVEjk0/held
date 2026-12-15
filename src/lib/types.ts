export type Tier = 'guaranteed' | 'standard'

export type EscrowStatus = 'held' | 'answered' | 'refunded' | 'declined' | 'paid'

export interface Creator {
  handle: string
  name: string
  tagline: string
  bio: string
  hue: number
  priceStandard: number
  priceGuaranteed: number
  windowHours: number
  penalty: number
  bond: number
  kept: number
  broken: number
  address: string
}

export interface Escrow {
  id: string
  creator: string
  fan: string
  fanAddress: string
  message: string
  tier: Tier
  amount: number
  penalty: number
  createdAt: number
  deadline: number
  status: EscrowStatus
  reply?: string
  repliedAt?: number
  settledAt?: number
}

export interface Session {
  name: string
  address: string
}
