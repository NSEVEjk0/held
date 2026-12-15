import { useHeld } from '../lib/store'
import { countdown, money } from '../lib/format'
import { Avatar, PromiseScore, StatusPill, useNow } from '../components/ui'
import type { Escrow } from '../lib/types'

function HeroCard({ escrow }: { escrow: Escrow | undefined }) {
  const now = useNow()
  if (!escrow) return null
  return (
    <div className="hero-card">
      <div className="hero-card-top">
        <span className="eyebrow">Guaranteed message</span>
        <StatusPill status={escrow.status} />
      </div>
      <p className="hero-quote">“{escrow.message.slice(0, 96)}…”</p>
      <div className="hero-amounts">
        <div>
          <span className="label">Held</span>
          <span className="amount">{money(escrow.amount)}</span>
        </div>
        <div>
          <span className="label">Ghost penalty</span>
          <span className="amount amount-soft">+{money(escrow.penalty)}</span>
        </div>
      </div>
      <div className="hero-timer">
        <span className="timer-dot" />
        <span>{escrow.status === 'held' ? countdown(escrow.deadline, now) : 'settled'}</span>
      </div>
      <p className="hero-foot">The creator can only claim this by replying.</p>
    </div>
  )
}

export default function Landing() {
  const { creators, escrows } = useHeld()
  const featured =
    escrows.find((escrow) => escrow.status === 'held') ??
    escrows.find((escrow) => escrow.tier === 'guaranteed')

  return (
    <main>
      <div className="console-ribbon">
        <span className="eyebrow">Escrow console</span>
        <span className="muted small">
          This is the engine and receipt demo. The product is the X / Instagram plugin.
        </span>
        <a className="link-quiet" href="#/flow">
          See the live plugin flow →
        </a>
      </div>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="kicker">Paid messages with a guarantee that holds</p>
            <h1 className="h1">
              Money held
              <br />
              until they reply.
            </h1>
            <p className="lede">
              Held turns a paid DM into a promise. Your payment sits in escrow until the creator answers.
              If they don't, it comes back — plus a penalty paid out of their bond.
            </p>
            <div className="cta-row">
              <a className="btn btn-primary" href="#/c/maya">
                Send a guaranteed message
              </a>
              <a className="btn btn-ghost" href="#/inbox">
                Open the creator inbox
              </a>
            </div>
            <ul className="trust-row">
              <li>No custody</li>
              <li>No chargebacks</li>
              <li>No account</li>
            </ul>
          </div>
          <HeroCard escrow={featured} />
        </div>
      </section>

      <section className="wrap section">
        <div className="features">
          <article className="feature">
            <span className="feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <rect x="4" y="10" width="16" height="10" rx="3" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <h3>Held, not sent</h3>
            <p>
              The payment leaves your wallet but not your control. The creator can only claim it by
              sending the reply.
            </p>
          </article>
          <article className="feature">
            <span className="feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <path d="M12 3v18M5 8h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h11" />
              </svg>
            </span>
            <h3>Ghosting costs them</h3>
            <p>
              Every guarantee is backed by a bond. Miss the deadline and the refund is automatic, with a
              penalty on top — paid by the creator, not by you.
            </p>
          </article>
          <article className="feature">
            <span className="feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <path d="M4 17l5-6 4 3 7-8" />
                <path d="M4 21h16" />
              </svg>
            </span>
            <h3>A score that means something</h3>
            <p>
              Promise score counts settled guarantees only: replies kept and replies missed. Not follower
              counts, not testimonials.
            </p>
          </article>
        </div>
      </section>

      <section className="wrap section" id="creators">
        <div className="section-head">
          <h2 className="h2">Creators who back their replies</h2>
          <p className="muted">Every guarantee is priced, timed, and bonded.</p>
        </div>
        <div className="creators">
          {creators.map((creator) => (
            <a className="card creator-card" href={`#/c/${creator.handle}`} key={creator.handle}>
              <div className="creator-top">
                <Avatar creator={creator} size={52} />
                <div>
                  <p className="creator-name">{creator.name}</p>
                  <p className="creator-tagline">{creator.tagline}</p>
                </div>
              </div>
              <PromiseScore creator={creator} compact />
              <div className="creator-foot">
                <span>
                  <span className="label">Guaranteed</span>
                  <span className="creator-price">{money(creator.priceGuaranteed)}</span>
                </span>
                <span className="creator-window">{creator.windowHours}h window</span>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className="wrap section" id="how">
        <div className="section-head">
          <h2 className="h2">How it works</h2>
          <p className="muted">Three steps, no intermediary holding the money.</p>
        </div>
        <ol className="steps">
          <li>
            <span className="step-number">1</span>
            <div>
              <h3>Pick a creator and a guarantee</h3>
              <p>
                Standard messages are paid immediately. Guaranteed messages are priced higher and backed
                by the creator's bond.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">2</span>
            <div>
              <h3>Send it. The money is held.</h3>
              <p>
                Your payment is locked against a deadline. The creator sees the message and the clock, not
                just the money.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">3</span>
            <div>
              <h3>Reply or refund — automatically</h3>
              <p>
                A reply claims the payment. No reply by the deadline settles the other way: your money
                returns, plus the penalty from their bond.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className="wrap section">
        <div className="banner">
          <div>
            <h2 className="h2">The inbox that can't ghost you.</h2>
            <p className="muted">
              Try it end to end: send a guaranteed message, open the creator inbox, reply — or move the
              demo clock forward and watch the refund land.
            </p>
          </div>
          <a className="btn btn-primary" href="#/c/maya">
            Start with Maya
          </a>
        </div>
      </section>
    </main>
  )
}
