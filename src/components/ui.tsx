import { useEffect, useState } from 'react'
import type { Creator, Escrow, EscrowStatus } from '../lib/types'
import { promiseScore } from '../lib/escrow'
import { nowMs } from '../lib/store'
import { pct } from '../lib/format'

export function useNow(interval = 1000): number {
  const [now, setNow] = useState(() => nowMs())
  useEffect(() => {
    const id = window.setInterval(() => setNow(nowMs()), interval)
    return () => window.clearInterval(id)
  }, [interval])
  return now
}

export function Avatar({
  creator,
  size = 48,
}: {
  creator: Creator
  size?: number
}) {
  const initials = creator.name
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
  return (
    <span
      className="avatar"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.34),
        background: `hsl(${creator.hue} 48% 90%)`,
        color: `hsl(${creator.hue} 42% 26%)`,
      }}
    >
      {initials}
    </span>
  )
}

const STATUS_LABEL: Record<EscrowStatus, string> = {
  held: 'Held',
  answered: 'Answered',
  refunded: 'Refunded',
  declined: 'Declined',
  paid: 'Paid',
}

export function StatusPill({ status }: { status: EscrowStatus }) {
  return <span className={`pill pill-${status}`}>{STATUS_LABEL[status]}</span>
}

export function PromiseScore({ creator, compact = false }: { creator: Creator; compact?: boolean }) {
  const score = promiseScore(creator)
  const width = score === null ? 0 : Math.round(score * 100)
  return (
    <div className={`score ${compact ? 'score-compact' : ''}`}>
      <div className="score-head">
        <span className="score-value">{pct(score)}</span>
        <span className="score-label">{compact ? 'kept' : 'promises kept'}</span>
      </div>
      <div className="score-track">
        <div className="score-fill" style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}

export function GuaranteeMeta({ creator }: { creator: Creator }) {
  return (
    <span className="guarantee-meta">
      {creator.windowHours}h window · ${creator.penalty} bond penalty
    </span>
  )
}

export function EscrowCard({ escrow }: { escrow: Escrow }) {
  return (
    <article className="card escrow">
      <header className="escrow-head">
        <div>
          <p className="eyebrow">{escrow.tier === 'guaranteed' ? 'Guaranteed message' : 'Standard message'}</p>
          <p className="escrow-fan">{escrow.fan}</p>
        </div>
        <StatusPill status={escrow.status} />
      </header>
      <p className="escrow-message">{escrow.message}</p>
      {escrow.reply && (
        <div className="reply-block">
          <p className="eyebrow">Reply</p>
          <p>{escrow.reply}</p>
        </div>
      )}
      <footer className="escrow-foot">
        <span className="mono">${escrow.amount}</span>
        {escrow.tier === 'guaranteed' && <span className="muted">+${escrow.penalty} penalty</span>}
        <a className="link-quiet" href={`#/r/${escrow.id}`}>
          Receipt
        </a>
      </footer>
    </article>
  )
}
