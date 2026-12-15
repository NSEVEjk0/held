import { useEffect, useState } from 'react'
import { money } from '../lib/format'

const API = (import.meta.env.VITE_HELD_API_URL as string | undefined) ?? 'http://localhost:8787'

interface PayCharge {
  id: string
  status: string
  amount: number
  penalty: number
  creator: { id: string; name: string; handle: string } | null
  paymentUrl?: string
  invoiceId?: string
}

export default function PayPage({ id }: { id: string }) {
  const [charge, setCharge] = useState<PayCharge | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    try {
      const response = await fetch(`${API}/v1/pay/${encodeURIComponent(id)}`)
      if (!response.ok) throw new Error('This payment link could not be loaded.')
      setCharge(await response.json())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the Held API.')
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function pay() {
    setBusy(true)
    try {
      const response = await fetch(`${API}/v1/pay/${encodeURIComponent(id)}/pay`, { method: 'POST' })
      if (!response.ok) throw new Error('The demo payment could not settle.')
      const body = (await response.json()) as { charge: PayCharge }
      setCharge(body.charge)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="wrap section pay-page">
      <a className="back" href="#/flow">
        ← Back to the live flow
      </a>
      <div className="card pay-card">
        <p className="eyebrow">Held checkout</p>
        <h1 className="h2">
          {charge ? `${money(charge.amount)} to reach ${charge.creator?.name ?? 'the creator'}` : 'Payment link'}
        </h1>
        <p className="muted">
          This page is the hosted side of the paywall. The stranger pays here; Held holds the payment and
          releases it when the creator replies.
        </p>

        {error && (
          <div className="pay-error">
            <p className="error">{error}</p>
            <p className="muted small">
              The reference API runs on <span className="mono">{API}</span>. Start it with
              <span className="mono"> npm run api</span>, or use the live simulator at
              <a className="link-quiet" href="#/flow"> /flow</a>.
            </p>
          </div>
        )}

        {charge && (
          <div className="pay-body">
            <dl className="facts">
              <div>
                <dt>Creator</dt>
                <dd>{charge.creator ? `@${charge.creator.handle}` : '—'}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>{money(charge.amount)}</dd>
              </div>
              <div>
                <dt>Bond penalty</dt>
                <dd>{money(charge.penalty)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{charge.status}</dd>
              </div>
            </dl>

            {charge.status === 'paywalled' ? (
              <button className="btn btn-primary btn-lg" onClick={pay} disabled={busy}>
                {busy ? 'Settling…' : `Pay ${money(charge.amount)} · deliver`}
              </button>
            ) : (
              <p className="pay-settled">
                {charge.status === 'held'
                  ? `Paid. The message is delivered and ${money(charge.amount)} is held until the reply.`
                  : `This charge is ${charge.status}.`}
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
