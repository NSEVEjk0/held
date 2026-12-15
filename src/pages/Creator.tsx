import { useState } from 'react'
import type { Creator, Tier } from '../lib/types'
import { canGuarantee, promiseScore } from '../lib/escrow'
import { fullDate, money, pct } from '../lib/format'
import { sendDM, useHeld } from '../lib/store'
import { Avatar, PromiseScore, useNow } from '../components/ui'

export default function CreatorPage({ creator }: { creator: Creator }) {
  const { escrows, session } = useHeld()
  const now = useNow()
  const [tier, setTier] = useState<Tier>('guaranteed')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sentId, setSentId] = useState<string | null>(null)

  const sent = sentId ? escrows.find((escrow) => escrow.id === sentId) : undefined
  const guaranteed = tier === 'guaranteed'
  const amount = guaranteed ? creator.priceGuaranteed : creator.priceStandard
  const deadline = now + creator.windowHours * 3_600_000
  const score = promiseScore(creator)
  const guaranteeReady = canGuarantee(creator)

  function send() {
    try {
      const escrow = sendDM(creator.handle, message, tier)
      setSentId(escrow.id)
      setError(null)
      setMessage('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
  }

  return (
    <main className="wrap section">
      <a className="back" href="#/">
        ← All creators
      </a>

      <div className="profile">
        <Avatar creator={creator} size={76} />
        <div className="profile-main">
          <h1 className="h2">{creator.name}</h1>
          <p className="profile-tagline">{creator.tagline}</p>
          <p className="profile-bio">{creator.bio}</p>
        </div>
        <div className="profile-stats">
          <div>
            <span className="label">Promise score</span>
            <span className="stat">{pct(score)}</span>
          </div>
          <div>
            <span className="label">Bond</span>
            <span className="stat">{money(creator.bond)}</span>
          </div>
          <div>
            <span className="label">Window</span>
            <span className="stat">{creator.windowHours}h</span>
          </div>
        </div>
      </div>

      <div className="composer-grid">
        <section className="card composer">
          {sent ? (
            <div className="sent">
              <span className="sent-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26">
                  <path d="M4 12.5l5 5L20 6.5" />
                </svg>
              </span>
              <h2 className="h3">{money(sent.amount)} is held</h2>
              <p className="muted">
                {sent.tier === 'guaranteed'
                  ? `${creator.name.split(' ')[0]} has until ${fullDate(sent.deadline)} to reply. If they don't, ${money(sent.amount + sent.penalty)} comes back automatically — your ${money(sent.amount)} plus ${money(sent.penalty)} from their bond.`
                  : 'Your message is delivered. Standard messages are paid immediately and are not refundable.'}
              </p>
              <div className="sent-actions">
                <a className="btn btn-primary" href={`#/r/${sent.id}`}>
                  View receipt
                </a>
                <a className="btn btn-ghost" href={`#/inbox?as=${creator.handle}`}>
                  Open {creator.name.split(' ')[0]}'s inbox
                </a>
                <button className="btn btn-quiet" onClick={() => setSentId(null)}>
                  Send another
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="composer-head">
                <h2 className="h3">Message {creator.name.split(' ')[0]}</h2>
                <span className="composer-as">as {session.name}</span>
              </div>

              <div className="tiers">
                <button
                  className={`tier ${guaranteed ? 'is-active' : ''}`}
                  onClick={() => setTier('guaranteed')}
                  disabled={!guaranteeReady}
                  type="button"
                >
                  <span className="tier-top">
                    <span className="tier-name">Guaranteed</span>
                    <span className="tier-price">{money(creator.priceGuaranteed)}</span>
                  </span>
                  <span className="tier-copy">
                    Held for {creator.windowHours}h. No reply → refund + {money(creator.penalty)} penalty.
                  </span>
                  {!guaranteeReady && <span className="tier-warn">Paused: bond below penalty.</span>}
                </button>
                <button
                  className={`tier ${!guaranteed ? 'is-active' : ''}`}
                  onClick={() => setTier('standard')}
                  type="button"
                >
                  <span className="tier-top">
                    <span className="tier-name">Standard</span>
                    <span className="tier-price">{money(creator.priceStandard)}</span>
                  </span>
                  <span className="tier-copy">Paid immediately. Jumps the queue, no guarantee.</span>
                </button>
              </div>

              <label className="field-label" htmlFor="message">
                Your message
              </label>
              <textarea
                id="message"
                className="textarea"
                rows={6}
                maxLength={1200}
                placeholder="Be specific. The clearer the question, the better the reply."
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <div className="composer-meta">
                <span>{message.length}/1200</span>
                {guaranteed && <span>Window closes {fullDate(deadline)}</span>}
              </div>

              {error && <p className="error">{error}</p>}

              <div className="composer-foot">
                <div className="summary">
                  <span className="label">{guaranteed ? 'Held now' : 'Charged now'}</span>
                  <span className="amount">{money(amount)}</span>
                  {guaranteed && (
                    <span className="summary-soft">
                      {money(amount + creator.penalty)} back if ignored
                    </span>
                  )}
                </div>
                <button className="btn btn-primary btn-lg" onClick={send} disabled={!message.trim()}>
                  {guaranteed ? `Hold ${money(amount)} and send` : `Pay ${money(amount)} and send`}
                </button>
              </div>
            </>
          )}
        </section>

        <aside className="side">
          <div className="card side-card">
            <p className="eyebrow">This creator</p>
            <PromiseScore creator={creator} />
            <dl className="facts">
              <div>
                <dt>Guaranteed replies</dt>
                <dd>{creator.kept}</dd>
              </div>
              <div>
                <dt>Missed</dt>
                <dd>{creator.broken}</dd>
              </div>
              <div>
                <dt>Bond</dt>
                <dd>{money(creator.bond)}</dd>
              </div>
              <div>
                <dt>Window</dt>
                <dd>{creator.windowHours}h</dd>
              </div>
            </dl>
          </div>

          <div className="card side-card">
            <p className="eyebrow">If you send a guarantee</p>
            <ol className="mini-steps">
              <li>
                <span className="dot" />
                {money(amount)} is held, not paid.
              </li>
              <li>
                <span className="dot" />
                They reply → they claim it.
              </li>
              <li>
                <span className="dot" />
                They don't reply in time → {money(amount + creator.penalty)} returns.
              </li>
            </ol>
          </div>
        </aside>
      </div>
    </main>
  )
}
