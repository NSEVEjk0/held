import type { Escrow } from '../lib/types'
import { useHeld } from '../lib/store'
import { fullDate, fakeHash, money, shortAddress } from '../lib/format'
import { StatusPill, useNow } from '../components/ui'
import { countdown } from '../lib/format'

export default function ReceiptPage({ escrow }: { escrow: Escrow }) {
  const { creators } = useHeld()
  const now = useNow(5000)
  const creator = creators.find((item) => item.handle === escrow.creator)
  const name = creator?.name ?? escrow.creator

  const timeline: { title: string; detail: string; time?: number }[] = [
    {
      title: 'Message sent',
      detail: `${escrow.fan} sent a ${escrow.tier === 'guaranteed' ? 'guaranteed' : 'standard'} message.`,
      time: escrow.createdAt,
    },
  ]

  if (escrow.tier === 'guaranteed') {
    timeline.push({
      title: 'Payment held',
      detail: `${money(escrow.amount)} locked until ${fullDate(escrow.deadline)}.`,
      time: escrow.createdAt,
    })
  }

  if (escrow.status === 'answered') {
    timeline.push({
      title: 'Reply received',
      detail: `${money(escrow.amount)} released to ${name}.`,
      time: escrow.repliedAt,
    })
  } else if (escrow.status === 'refunded') {
    timeline.push({
      title: 'Window closed',
      detail: `No reply by the deadline. ${money(escrow.amount + escrow.penalty)} returned to ${escrow.fan}.`,
      time: escrow.deadline,
    })
  } else if (escrow.status === 'declined') {
    timeline.push({
      title: 'Declined',
      detail: `${money(escrow.amount)} returned. No penalty applied.`,
      time: escrow.settledAt,
    })
  } else if (escrow.status === 'paid') {
    timeline.push({
      title: 'Paid',
      detail: 'Standard message: charged immediately, no guarantee.',
      time: escrow.createdAt,
    })
  }

  return (
    <main className="wrap section">
      <a className="back" href={`#/c/${escrow.creator}`}>
        ← {name}
      </a>

      <div className="receipt-grid">
        <section className="card receipt">
          <header className="receipt-head">
            <div>
              <p className="eyebrow">Escrow receipt</p>
              <h1 className="h2">
                {escrow.status === 'held'
                  ? `${money(escrow.amount)} is held`
                  : escrow.status === 'answered'
                    ? `${money(escrow.amount)} released`
                    : escrow.status === 'refunded'
                      ? `${money(escrow.amount + escrow.penalty)} refunded`
                      : escrow.status === 'declined'
                        ? `${money(escrow.amount)} returned`
                        : `${money(escrow.amount)} paid`}
              </h1>
            </div>
            <StatusPill status={escrow.status} />
          </header>

          {escrow.status === 'held' && (
            <div className="receipt-held">
              <span className="timer-dot" />
              {countdown(escrow.deadline, now)} — if there is no reply, the refund releases itself.
            </div>
          )}

          <p className="receipt-message">“{escrow.message}”</p>

          {escrow.reply && (
            <div className="reply-block">
              <p className="eyebrow">Reply from {name}</p>
              <p>{escrow.reply}</p>
            </div>
          )}

          <ol className="timeline">
            {timeline.map((item) => (
              <li key={item.title}>
                <span className="timeline-dot" />
                <div>
                  <p className="timeline-title">{item.title}</p>
                  <p className="timeline-detail">{item.detail}</p>
                  {item.time && <p className="tiny muted">{fullDate(item.time)}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <aside className="side">
          <div className="card side-card">
            <p className="eyebrow">Details</p>
            <dl className="facts">
              <div>
                <dt>From</dt>
                <dd>
                  {escrow.fan}
                  <span className="mono tiny block">{shortAddress(escrow.fanAddress)}</span>
                </dd>
              </div>
              <div>
                <dt>To</dt>
                <dd>
                  {name}
                  <span className="mono tiny block">{creator ? shortAddress(creator.address) : ''}</span>
                </dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>{money(escrow.amount)}</dd>
              </div>
              <div>
                <dt>Bond penalty</dt>
                <dd>{escrow.penalty ? money(escrow.penalty) : '—'}</dd>
              </div>
              <div>
                <dt>Deadline</dt>
                <dd>{escrow.tier === 'guaranteed' ? fullDate(escrow.deadline) : '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="card side-card">
            <p className="eyebrow">Proof</p>
            <p className="tiny muted">
              In production these are the escrow and settlement transaction hashes. In this demo they are
              derived from the receipt id.
            </p>
            <dl className="facts mono tiny">
              <div>
                <dt>escrow</dt>
                <dd>{fakeHash(`${escrow.id}:escrow`)}</dd>
              </div>
              <div>
                <dt>settlement</dt>
                <dd>{fakeHash(`${escrow.id}:${escrow.status}`)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </main>
  )
}
