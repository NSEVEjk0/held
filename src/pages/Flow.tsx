import { useEffect, useRef, useState } from 'react'
import {
  HOUR,
  attachInvoice,
  bondAfterGhost,
  declineCharge,
  inbound,
  payCharge,
  promiseScore,
  refundCharge,
  replyToCharge,
} from '../lib/gateway'
import type { CreatorPolicy, GatewayCharge, Tier } from '../lib/gateway'
import { countdown, fullDate, money, pct } from '../lib/format'

const CREATOR: CreatorPolicy = {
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
  allowlist: [],
  autoDeliverKnown: true,
}

const STRANGER = {
  senderId: 'stranger_jules',
  senderHandle: 'jules',
  message:
    'Hey Maya — I love your onboarding work. I am applying to studios next month and would love your eyes on my portfolio. What would you cut first?',
}

type LogEntry = { method: string; path: string; status: string; at: number }

function logEntry(method: string, path: string, status: string): LogEntry {
  return { method, path, status, at: Date.now() }
}

function newCharge(now: number, tier: Tier = 'guaranteed'): GatewayCharge | null {
  const result = inbound(
    CREATOR,
    {
      platform: 'x',
      creatorId: CREATOR.id,
      threadId: 'thread_jules',
      senderId: STRANGER.senderId,
      senderHandle: STRANGER.senderHandle,
      message: STRANGER.message,
      tier,
    },
    [],
    now,
  )
  if (!result.charge) return null
  return attachInvoice(result.charge, 'inv_demo', `#/pay/${result.charge.id}`)
}

export default function FlowPage() {
  const [now, setNow] = useState(() => Date.now())
  const offset = useRef(0)
  const [creator, setCreator] = useState<CreatorPolicy>({ ...CREATOR })
  const [charge, setCharge] = useState<GatewayCharge | null>(() => newCharge(Date.now()))
  const [draft, setDraft] = useState('')
  const [log, setLog] = useState<LogEntry[]>(() => [
    logEntry('POST', '/v1/inbound', '200 paywall'),
    logEntry('GET', '/v1/pay/:id', '200 open'),
  ])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + offset.current), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!charge || charge.status !== 'held') return
    const due = refundChargeIfDue(charge, now)
    if (!due) return
    setCharge(due)
    setCreator((current) => ({
      ...current,
      bond: bondAfterGhost(current),
      broken: current.broken + 1,
    }))
    setLog((current) => [logEntry('POST', `/v1/charges/${charge.id}/refund`, '200 refunded'), ...current])
  }, [charge, now])

  function pay() {
    if (!charge || charge.status !== 'paywalled') return
    const paid = payCharge(charge, now, creator.windowHours)
    setCharge(paid)
    setLog((current) => [logEntry('POST', `/v1/charges/${charge.id}/pay`, '200 held'), ...current])
  }

  function sendReply() {
    if (!charge || charge.status !== 'held') return
    try {
      const answered = replyToCharge(charge, draft, now)
      setCharge(answered)
      setCreator((current) => ({ ...current, kept: current.kept + 1 }))
      setLog((current) => [logEntry('POST', `/v1/charges/${charge.id}/reply`, '200 answered'), ...current])
      setDraft('')
    } catch (error) {
      setLog((current) => [
        logEntry('POST', `/v1/charges/${charge.id}/reply`, error instanceof Error ? error.message : 'error'),
        ...current,
      ])
    }
  }

  function decline() {
    if (!charge || charge.status !== 'held') return
    const declined = declineCharge(charge, now)
    setCharge(declined)
    setLog((current) => [logEntry('POST', `/v1/charges/${charge.id}/decline`, '200 declined'), ...current])
  }

  function advance(hours: number) {
    offset.current += hours * HOUR
    setNow(Date.now() + offset.current)
    setLog((current) => [logEntry('POST', '/v1/demo/clock', `+${hours}h`), ...current])
  }

  function reset(tier: Tier = 'guaranteed') {
    const time = Date.now()
    offset.current = 0
    setNow(time)
    setCreator({ ...CREATOR })
    setCharge(newCharge(time, tier))
    setDraft('')
    setLog([
      logEntry('POST', '/v1/inbound', tier === 'standard' ? '200 delivered' : '200 paywall'),
      logEntry('GET', '/v1/pay/:id', '200 open'),
    ])
  }

  const score = promiseScore(creator)
  const paid = charge?.status === 'held' && charge.tier === 'guaranteed'
  const standardPaid = charge?.status === 'held' && charge.tier === 'standard'
  const answered = charge?.status === 'answered'
  const refunded = charge?.status === 'refunded'
  const declined = charge?.status === 'declined'

  return (
    <main className="wrap section flow-page">
      <div className="flow-head">
        <div>
          <p className="eyebrow">The plugin, live</p>
          <h1 className="h2">A stranger DMs you. Held does the charging.</h1>
          <p className="lede">
            This is the flow the X and Instagram extension runs on your real DM page. The message stays
            locked in the gateway until the stranger pays; your reply is what releases the money.
          </p>
        </div>
        <div className="flow-meta">
          <span className="pill pill-held">X · @{creator.platformAccount}</span>
          <span className="muted small">Maya's settings: {money(creator.price)} · {creator.windowHours}h · {money(creator.penalty)} bond penalty</span>
        </div>
      </div>

      <div className="flow-grid">
        <section className="card flow-card">
          <header className="phone-head">
            <span className="platform-dot">X</span>
            <div>
              <p className="phone-title">@{STRANGER.senderHandle}</p>
              <p className="tiny muted">stranger · not in your allowlist</p>
            </div>
            <span className="phone-badge">DM</span>
          </header>

          <div className="dm-thread">
            <div className="dm-row is-fan">
              <div className="dm-bubble is-fan">{STRANGER.message}</div>
            </div>

            {charge?.status === 'paywalled' && (
              <div className="dm-row">
                <div className="paywall-bubble">
                  <p className="eyebrow">Held · paywall</p>
                  <p className="paywall-title">{money(charge.amount)} to deliver this message</p>
                  <p className="tiny muted">
                    {creator.name} guarantees a reply within {creator.windowHours}h. No reply → full refund
                    plus {money(charge.penalty)} from the bond.
                  </p>
                  <button className="btn btn-primary btn-sm" onClick={pay}>
                    Pay {money(charge.amount)} · deliver
                  </button>
                </div>
              </div>
            )}

            {paid && (
              <>
                <p className="dm-system">Payment held. Message delivered to Maya.</p>
                <div className="dm-row is-fan">
                  <div className="dm-bubble is-fan is-soft">Waiting for Maya's reply…</div>
                </div>
              </>
            )}

            {standardPaid && (
              <p className="dm-system">
                Standard message paid · {money(charge.amount)}. Delivered immediately, no guarantee.
              </p>
            )}

            {answered && (
              <>
                <p className="dm-system">Answered · {money(charge.amount)} released.</p>
                <div className="dm-row">
                  <div className="dm-bubble is-creator">{charge.reply}</div>
                </div>
              </>
            )}

            {refunded && (
              <p className="dm-system is-refund">
                Window closed. {money(charge.amount + charge.penalty)} refunded to @{STRANGER.senderHandle} —
                {money(charge.amount)} held plus {money(charge.penalty)} from the bond.
              </p>
            )}

            {declined && (
              <p className="dm-system">Declined. {money(charge.amount)} returned; no penalty.</p>
            )}
          </div>

          <footer className="phone-foot">
            <span className="muted tiny">The stranger never enters a code or creates an account.</span>
            <span className="mono tiny">POST /v1/inbound</span>
          </footer>
        </section>

        <section className="card flow-card">
          <header className="phone-head">
            <span className="platform-dot is-green">H</span>
            <div>
              <p className="phone-title">Maya's inbox</p>
              <p className="tiny muted">Held plugin · @{creator.platformAccount}</p>
            </div>
            <span className="phone-badge is-green">PLUGIN</span>
          </header>

          <div className="creator-panel">
            <div className="creator-stats">
              <div>
                <span className="label">Bond</span>
                <span className="stat">{money(creator.bond)}</span>
              </div>
              <div>
                <span className="label">Promise score</span>
                <span className="stat">{pct(score)}</span>
              </div>
              <div>
                <span className="label">Held now</span>
                <span className="stat">{charge?.status === 'held' ? money(charge.amount) : '—'}</span>
              </div>
            </div>

            {charge?.status === 'paywalled' && (
              <div className="locked">
                <span className="lock-mark">Locked</span>
                <p className="locked-copy">
                  New message from @{STRANGER.senderHandle}. Held is waiting for {money(charge.amount)}. It
                  is not in your inbox yet.
                </p>
                <p className="locked-preview">“{STRANGER.message.slice(0, 80)}…”</p>
              </div>
            )}

            {paid && (
              <div className="delivered">
                <div className="delivered-head">
                  <span className="pill pill-held">Held {money(charge.amount)}</span>
                  <span className="held-clock">{charge.deadline ? countdown(charge.deadline, now) : ''}</span>
                </div>
                <p className="delivered-message">{STRANGER.message}</p>
                <textarea
                  className="textarea textarea-sm"
                  rows={4}
                  placeholder="Reply in your normal DM voice. The reply claims the payment."
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <div className="held-actions">
                  <button className="btn btn-primary btn-sm" onClick={sendReply} disabled={!draft.trim()}>
                    Send reply · claim {money(charge.amount)}
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={decline}>
                    Decline and refund
                  </button>
                  <button className="btn btn-quiet btn-sm" onClick={() => advance(24)}>
                    Advance 24h
                  </button>
                </div>
              </div>
            )}

            {standardPaid && (
              <div className="delivered">
                <div className="delivered-head">
                  <span className="pill pill-paid">Paid</span>
                  <span className="muted tiny">{money(charge.amount)} charged immediately</span>
                </div>
                <p className="delivered-message">{STRANGER.message}</p>
                <p className="settled-note">
                  Standard messages are delivered immediately and carry no deadline or refund.
                </p>
              </div>
            )}

            {answered && (
              <div className="delivered">
                <div className="delivered-head">
                  <span className="pill pill-answered">Answered</span>
                  <span className="muted tiny">{money(charge.amount)} released</span>
                </div>
                <p className="delivered-message">{STRANGER.message}</p>
                <div className="reply-block">
                  <p className="eyebrow">Your reply</p>
                  <p>{charge.reply}</p>
                </div>
              </div>
            )}

            {refunded && (
              <div className="delivered">
                <div className="delivered-head">
                  <span className="pill pill-refunded">Refunded</span>
                  <span className="muted tiny">
                    {money(charge.amount + charge.penalty)} back · bond {money(creator.bond)}
                  </span>
                </div>
                <p className="delivered-message">{STRANGER.message}</p>
                <p className="settled-note">
                  The window closed with no reply. The payment and the bond penalty returned automatically.
                  Promise score is now {pct(score)}.
                </p>
              </div>
            )}

            {declined && (
              <div className="delivered">
                <div className="delivered-head">
                  <span className="pill pill-declined">Declined</span>
                  <span className="muted tiny">{money(charge.amount)} returned · no penalty</span>
                </div>
                <p className="delivered-message">{STRANGER.message}</p>
                <p className="settled-note">Declining is a reply, so the bond is untouched.</p>
              </div>
            )}

            {!charge && (
              <div className="delivered">
                <div className="delivered-head">
                  <span className="pill pill-paid">Delivered</span>
                  <span className="muted tiny">no paywall</span>
                </div>
                <p className="delivered-message">{STRANGER.message}</p>
                <p className="settled-note">This sender is on the allowlist.</p>
              </div>
            )}
          </div>

          <footer className="phone-foot">
            <span className="muted tiny">The message is delivered only after payment.</span>
            <span className="mono tiny">POST /v1/charges/:id/reply</span>
          </footer>
        </section>
      </div>

      <div className="flow-controls">
        <button className="btn btn-ghost btn-sm" onClick={() => reset('guaranteed')}>
          Run it again
        </button>
        <button className="btn btn-quiet btn-sm" onClick={() => reset('standard')}>
          New DM · standard {money(creator.standardPrice)}
        </button>
        <span className="muted tiny">
          The clock is live; “Advance 24h” settles the guarantee the same way a real deadline would.
        </span>
      </div>

      <section className="gateway-log card">
        <header className="gateway-log-head">
          <div>
            <p className="eyebrow">Gateway log</p>
            <p className="muted small">The extension and the hosted plugin call these endpoints.</p>
          </div>
          <a className="link-quiet" href="#/api">
            Read the API →
          </a>
        </header>
        <ol>
          {log.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              <span className={`method method-${entry.method.toLowerCase()}`}>{entry.method}</span>
              <span className="mono">{entry.path}</span>
              <span className="log-status">{entry.status}</span>
              <span className="tiny muted">{fullDate(entry.at)}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="flow-note muted small">
        The same charge is in the browser extension on the creator's DM page. The extension code and the
        API reference are in the repository; the hosted flow above uses the same pure state machine.
      </p>
    </main>
  )
}

function refundChargeIfDue(charge: GatewayCharge, now: number): GatewayCharge | null {
  if (charge.status !== 'held' || charge.deadline === undefined || now <= charge.deadline) return null
  return refundCharge(charge, now)
}
