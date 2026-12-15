import { useMemo, useState } from 'react'
import { decline, refundNow, replyTo, useHeld } from '../lib/store'
import { countdown, fullDate, money, shortAddress } from '../lib/format'
import { Avatar, StatusPill, useNow } from '../components/ui'
import type { Creator, Escrow } from '../lib/types'

type Filter = 'all' | 'held' | 'settled'

function initialHandle(creators: Creator[]): string {
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  const requested = params.get('as')
  if (requested && creators.some((creator) => creator.handle === requested)) return requested
  return creators[0]?.handle ?? ''
}

export default function InboxPage() {
  const { creators, escrows } = useHeld()
  const [handle, setHandle] = useState(() => initialHandle(creators))
  const [filter, setFilter] = useState<Filter>('all')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const now = useNow()

  const creator = creators.find((item) => item.handle === handle) ?? creators[0]
  const mine = useMemo(
    () =>
      escrows
        .filter((escrow) => escrow.creator === creator?.handle)
        .sort((a, b) => b.createdAt - a.createdAt),
    [escrows, creator?.handle],
  )

  const visible = mine.filter((escrow) => {
    if (filter === 'held') return escrow.status === 'held'
    if (filter === 'settled') return escrow.status !== 'held'
    return true
  })

  const heldValue = mine
    .filter((escrow) => escrow.status === 'held')
    .reduce((sum, escrow) => sum + escrow.amount, 0)

  function switchCreator(next: string) {
    setHandle(next)
    window.history.replaceState(null, '', `#/inbox?as=${next}`)
  }

  function reply(escrow: Escrow) {
    try {
      replyTo(escrow.id, drafts[escrow.id] ?? '')
      setErrors((current) => ({ ...current, [escrow.id]: undefined }))
      setDrafts((current) => ({ ...current, [escrow.id]: '' }))
    } catch (err) {
      setErrors((current) => ({
        ...current,
        [escrow.id]: err instanceof Error ? err.message : 'Could not send the reply.',
      }))
    }
  }

  function settle(escrow: Escrow, kind: 'decline' | 'refund') {
    try {
      if (kind === 'decline') decline(escrow.id)
      else refundNow(escrow.id)
    } catch (err) {
      setErrors((current) => ({
        ...current,
        [escrow.id]: err instanceof Error ? err.message : 'Could not settle the message.',
      }))
    }
  }

  if (!creator) return null

  return (
    <main className="wrap section">
      <div className="inbox-head">
        <div>
          <h1 className="h2">Inbox</h1>
          <p className="muted">Guaranteed messages carry a clock. Every reply is a claim.</p>
        </div>
        <div className="inbox-stats">
          <div>
            <span className="label">Held now</span>
            <span className="stat">{money(heldValue)}</span>
          </div>
          <div>
            <span className="label">Waiting</span>
            <span className="stat">{mine.filter((escrow) => escrow.status === 'held').length}</span>
          </div>
        </div>
      </div>

      <div className="creator-switch" role="tablist" aria-label="Choose a creator">
        {creators.map((item) => (
          <button
            key={item.handle}
            role="tab"
            aria-selected={item.handle === creator.handle}
            className={`switch-pill ${item.handle === creator.handle ? 'is-active' : ''}`}
            onClick={() => switchCreator(item.handle)}
          >
            <Avatar creator={item} size={26} />
            {item.name.split(' ')[0]}
          </button>
        ))}
      </div>

      <div className="inbox-bar">
        <div className="filters">
          {(['all', 'held', 'settled'] as Filter[]).map((value) => (
            <button
              key={value}
              className={`filter ${filter === value ? 'is-active' : ''}`}
              onClick={() => setFilter(value)}
            >
              {value === 'all' ? 'All' : value === 'held' ? 'Waiting' : 'Settled'}
            </button>
          ))}
        </div>
        <span className="muted small">
          Viewing {creator.name}'s inbox · {shortAddress(creator.address)}
        </span>
      </div>

      <div className="inbox-list">
        {visible.length === 0 && <p className="empty">Nothing here yet.</p>}
        {visible.map((escrow) => (
          <article className="card message" key={escrow.id}>
            <header className="message-head">
              <div className="message-who">
                <span className="fan-avatar" aria-hidden="true">
                  {escrow.fan.slice(0, 1)}
                </span>
                <div>
                  <p className="message-fan">{escrow.fan}</p>
                  <p className="mono small muted">{shortAddress(escrow.fanAddress)}</p>
                </div>
              </div>
              <div className="message-badges">
                <span className={`tag ${escrow.tier === 'guaranteed' ? 'tag-guaranteed' : 'tag-standard'}`}>
                  {escrow.tier === 'guaranteed' ? 'Guaranteed' : 'Standard'}
                </span>
                <StatusPill status={escrow.status} />
              </div>
            </header>

            <p className="message-body">{escrow.message}</p>

            {escrow.status === 'held' && (
              <div className="held-box">
                <div className="held-meta">
                  <span>
                    <span className="label">Held</span> {money(escrow.amount)}
                  </span>
                  <span>
                    <span className="label">Penalty if ignored</span> {money(escrow.penalty)}
                  </span>
                  <span className="held-clock">{countdown(escrow.deadline, now)}</span>
                </div>
                <textarea
                  className="textarea textarea-sm"
                  rows={3}
                  placeholder="Write the reply that claims the payment…"
                  value={drafts[escrow.id] ?? ''}
                  onChange={(event) =>
                    setDrafts((current) => ({ ...current, [escrow.id]: event.target.value }))
                  }
                />
                {errors[escrow.id] && <p className="error">{errors[escrow.id]}</p>}
                <div className="held-actions">
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => reply(escrow)}
                    disabled={!(drafts[escrow.id] ?? '').trim()}
                  >
                    Send reply · claim {money(escrow.amount)}
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => settle(escrow, 'decline')}>
                    Decline and refund
                  </button>
                  {now > escrow.deadline && (
                    <button className="btn btn-quiet btn-sm" onClick={() => settle(escrow, 'refund')}>
                      Release refund
                    </button>
                  )}
                </div>
              </div>
            )}

            {escrow.status === 'answered' && (
              <div className="reply-block">
                <p className="eyebrow">Your reply · {escrow.repliedAt ? fullDate(escrow.repliedAt) : ''}</p>
                <p>{escrow.reply}</p>
                <p className="settled-note">
                  {money(escrow.amount)} released to {creator.name.split(' ')[0]}.
                </p>
              </div>
            )}

            {escrow.status === 'refunded' && (
              <div className="settled-box settled-refunded">
                <p>
                  <strong>Refunded automatically.</strong> {money(escrow.amount + escrow.penalty)} returned
                  to {escrow.fan} — {money(escrow.amount)} held plus {money(escrow.penalty)} from the bond.
                </p>
                {escrow.settledAt && <p className="small muted">Settled {fullDate(escrow.settledAt)}</p>}
              </div>
            )}

            {escrow.status === 'declined' && (
              <div className="settled-box">
                <p>
                  <strong>Declined.</strong> {money(escrow.amount)} returned. No penalty — declining is a
                  reply.
                </p>
              </div>
            )}

            {escrow.status === 'paid' && (
              <div className="settled-box">
                <p>
                  <strong>Paid.</strong> Standard messages are charged immediately and carry no
                  guarantee.
                </p>
              </div>
            )}

            <footer className="message-foot">
              <span className="mono small muted">{escrow.id}</span>
              <a className="link-quiet" href={`#/r/${escrow.id}`}>
                Receipt
              </a>
            </footer>
          </article>
        ))}
      </div>
    </main>
  )
}
