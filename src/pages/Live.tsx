import { useEffect, useState } from 'react'

const ENV = import.meta.env as Record<string, string | undefined>
const API_URL = (ENV.VITE_HELD_API_URL ?? '').replace(/\/+$/, '')
const API_KEY = ENV.VITE_HELD_API_KEY ?? 'held_demo_key'

interface Charge {
  id: string
  status: string
  amount: number
  penalty: number
  delivered: boolean
  invoiceId?: string
  invoiceAddress?: string
  refundInvoice?: string
  refundPaymentHash?: string
  refundStatus?: string
  reply?: string
}

interface Creator {
  name: string
  bond: number
  kept: number
  broken: number
  price: number
  windowHours: number
  penalty: number
}

interface FiberPay {
  payment_hash: string
  status: string
  fee?: string | null
  rail?: string
}

interface FiberRefund {
  payment_hash: string
  status: string
  fee?: string | null
  direction?: string
}

async function callApi<T>(path: string, options: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(options.auth ? { authorization: `Bearer ${API_KEY}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(60_000),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : `HTTP ${response.status}`)
  }
  return data as T
}

function money(amount: number): string {
  return `$${amount.toFixed(amount % 1 === 0 ? 0 : 2)}`
}

function shortHash(value?: string): string {
  if (!value) return ''
  return value.length > 20 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value
}

export default function LivePage() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'busy' | 'ready' | 'error' | 'unconfigured'>(
    API_URL ? 'idle' : 'unconfigured',
  )
  const [error, setError] = useState('')
  const [charge, setCharge] = useState<Charge | null>(null)
  const [creator, setCreator] = useState<Creator | null>(null)
  const [fiberPay, setFiberPay] = useState<FiberPay | null>(null)
  const [fiberRefund, setFiberRefund] = useState<FiberRefund | null>(null)
  const [draft, setDraft] = useState('')
  const [busyAction, setBusyAction] = useState('')
  const [copied, setCopied] = useState(false)
  const [railInfo, setRailInfo] = useState<{ rail: string; currency: string } | null>(null)

  useEffect(() => {
    if (!API_URL) return
    let cancelled = false
    async function init() {
      try {
        const health = await callApi<{ rail: string; currency?: string }>('/health')
        if (cancelled) return
        setRailInfo({ rail: health.rail, currency: health.currency ?? 'Fibt' })
        const creatorData = await callApi<{ creator: Creator }>('/v1/creators/creator_maya', { auth: true })
        if (!cancelled) setCreator(creatorData.creator)
      } catch (err) {
        if (!cancelled) {
          setStatus('error')
          setError(err instanceof Error ? err.message : 'Gateway unavailable')
        }
      }
    }
    void init()
    return () => {
      cancelled = true
    }
  }, [])

  async function refreshCreator() {
    try {
      const data = await callApi<{ creator: Creator }>('/v1/creators/creator_maya', { auth: true })
      setCreator(data.creator)
    } catch {
      /* creator stats refresh is best-effort */
    }
  }

  async function startCharge() {
    if (status === 'busy') return
    setStatus('busy')
    setBusyAction('start')
    setError('')
    setFiberPay(null)
    setFiberRefund(null)
    setDraft('')
    setCharge(null)
    try {
      const data = await callApi<{ charge: Charge }>('/v1/inbound', {
        method: 'POST',
        auth: true,
        body: {
          platform: 'x',
          creatorId: 'creator_maya',
          threadId: `thread_live_${Date.now()}`,
          senderId: `stranger_${Math.random().toString(36).slice(2, 8)}`,
          senderHandle: 'jules',
          message: 'Hey Maya — I love your onboarding work. Would you look at my portfolio before I apply?',
        },
      })
      setCharge(data.charge)
      setStatus('ready')
      void refreshCreator()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create charge')
      setStatus('error')
    } finally {
      setBusyAction('')
    }
  }

  async function payInvoice() {
    if (!charge || busyAction) return
    setBusyAction('pay')
    setError('')
    try {
      const data = await callApi<{ charge: Charge; fiber?: FiberPay }>(`/v1/pay/${charge.id}/pay`, { method: 'POST', body: {} })
      setCharge(data.charge)
      if (data.fiber) setFiberPay(data.fiber)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fiber payment failed')
    } finally {
      setBusyAction('')
    }
  }

  async function sendReply() {
    if (!charge || !draft.trim() || busyAction) return
    setBusyAction('reply')
    setError('')
    try {
      const data = await callApi<{ charge: Charge }>(`/v1/charges/${charge.id}/reply`, {
        method: 'POST',
        auth: true,
        body: { text: draft.trim() },
      })
      setCharge(data.charge)
      setDraft('')
      void refreshCreator()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reply failed')
    } finally {
      setBusyAction('')
    }
  }

  async function simulateGhost() {
    if (!charge || busyAction) return
    setBusyAction('refund')
    setError('')
    try {
      const data = await callApi<{ charge: Charge; fiberRefund?: FiberRefund }>(`/v1/charges/${charge.id}/refund`, {
        method: 'POST',
        auth: true,
        body: { simulateDeadline: true },
      })
      setCharge(data.charge)
      if (data.fiberRefund) setFiberRefund(data.fiberRefund)
      void refreshCreator()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed')
    } finally {
      setBusyAction('')
    }
  }

  async function copyInvoice() {
    if (!charge?.invoiceAddress) return
    try {
      await navigator.clipboard.writeText(charge.invoiceAddress)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard may be unavailable in some browsers */
    }
  }

  if (status === 'unconfigured') {
    return (
      <main className="wrap section live-page">
        <div className="live-head">
          <p className="eyebrow">Live on Fiber testnet</p>
          <h1 className="h2">A real DM paywall, settled over Fiber.</h1>
          <p className="lede">
            This build does not have a gateway endpoint configured. Run the reference gateway with a Fiber
            testnet node and set <code>VITE_HELD_API_URL</code>, or open the browser flow preview.
          </p>
          <div className="cta-row" style={{ marginTop: 20 }}>
            <a className="btn btn-primary" href="#/flow">Open the flow preview</a>
            <a className="btn btn-ghost" href="#/api">API reference</a>
          </div>
        </div>
      </main>
    )
  }

  const paywalled = charge?.status === 'paywalled'
  const held = charge?.status === 'held'
  const answered = charge?.status === 'answered'
  const refunded = charge?.status === 'refunded'
  const score = creator ? Math.round((creator.kept / Math.max(1, creator.kept + creator.broken)) * 100) : null

  return (
    <main className="wrap section live-page">
      <div className="live-head">
        <div>
          <p className="eyebrow">Live on Fiber testnet</p>
          <h1 className="h2">A real DM paywall, settled over Fiber.</h1>
          <p className="lede">
            This page talks to the Held gateway connected to a Fiber node on CKB testnet. Payments move
            real testnet <code>Fibt</code> over a Fiber channel — no real money. The stranger needs no
            extension or account; the creator's reply releases the payment.
          </p>
        </div>
        <div className="live-rail">
          <span className="pill pill-held">{railInfo?.rail ?? 'FiberRpcRail'}</span>
          <span className="muted small">{railInfo?.currency ?? 'Fibt'} · CKB testnet</span>
        </div>
      </div>

      {error ? (
        <div className="live-error" role="alert">
          <strong>Gateway:</strong> {error}{' '}
          <a className="link-quiet" href="#/flow">
            Use the flow preview →
          </a>
        </div>
      ) : null}

      {!charge ? (
        <section className="card live-start">
          <div>
            <p className="eyebrow">Start a live charge</p>
            <h2 className="h3">Send a test DM to Maya.</h2>
            <p className="muted">
              Creates a real charge on the gateway and a real Fiber testnet invoice for {money(creator?.price ?? 15)}.
            </p>
          </div>
          <button className="btn btn-primary" type="button" onClick={startCharge} disabled={busyAction === 'start'}>
            {busyAction === 'start' ? 'Creating Fiber invoice…' : `Send a test DM · ${money(creator?.price ?? 15)}`}
          </button>
        </section>
      ) : (
        <div className="flow-grid live-grid">
          <section className="card flow-card">
            <header className="phone-head">
              <span className="platform-dot">X</span>
              <div>
                <p className="phone-title">@jules</p>
                <p className="tiny muted">stranger · not in your allowlist</p>
              </div>
              <span className="phone-badge">DM · LIVE</span>
            </header>
            <div className="dm-thread">
              <div className="dm-row is-fan">
                <div className="dm-bubble is-fan">
                  Hey Maya — I love your onboarding work. Would you look at my portfolio before I apply?
                </div>
              </div>

              {paywalled ? (
                <div className="dm-row">
                  <div className="paywall-bubble">
                    <p className="eyebrow">Held · paywall</p>
                    <p className="paywall-title">{money(charge.amount)} to deliver this message</p>
                    <p className="tiny muted">
                      {creator?.name ?? 'Maya Okonkwo'} guarantees a reply within {creator?.windowHours ?? 24}h.
                      No reply → full refund plus {money(charge.penalty)} from the bond.
                    </p>
                    <button className="btn btn-primary btn-sm" type="button" onClick={payInvoice} disabled={Boolean(busyAction)}>
                      {busyAction === 'pay' ? 'Settling Fiber invoice…' : `Pay ${money(charge.amount)} on Fiber testnet`}
                    </button>
                  </div>
                </div>
              ) : null}

              {held || answered || refunded ? (
                <p className="dm-system">
                  {refunded
                    ? `Paid on Fiber testnet · ${money(charge.amount + charge.penalty)} refunded to the stranger`
                    : `Paid on Fiber testnet · ${money(charge.amount)} held · message delivered`}
                </p>
              ) : null}
              {held ? (
                <div className="dm-row is-fan">
                  <div className="dm-bubble is-fan is-soft">Waiting for Maya's reply…</div>
                </div>
              ) : null}
              {answered ? (
                <>
                  <p className="dm-system">Answered · {money(charge.amount)} released.</p>
                  <div className="dm-row">
                    <div className="dm-bubble is-creator">{charge.reply}</div>
                  </div>
                </>
              ) : null}
              {refunded ? (
                <p className="dm-system is-refund">
                  Window closed. {money(charge.amount + charge.penalty)} refunded to @jules over Fiber —{' '}
                  {money(charge.amount)} held plus {money(charge.penalty)} from the bond.
                </p>
              ) : null}

              {fiberPay ? (
                <div className="live-tx">
                  <span>Fiber payment</span>
                  <code>{shortHash(fiberPay.payment_hash)}</code>
                  <strong>{fiberPay.status}</strong>
                </div>
              ) : null}
              {fiberRefund ? (
                <div className="live-tx">
                  <span>Fiber refund</span>
                  <code>{shortHash(fiberRefund.payment_hash)}</code>
                  <strong>{fiberRefund.status}</strong>
                </div>
              ) : null}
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
                <p className="tiny muted">Held gateway · Fiber node</p>
              </div>
              <span className="phone-badge is-green">LIVE</span>
            </header>
            <div className="creator-panel">
              <div className="creator-stats">
                <div>
                  <span className="label">Bond</span>
                  <span className="stat">{money(creator?.bond ?? 120)}</span>
                </div>
                <div>
                  <span className="label">Promise score</span>
                  <span className="stat">{score === null ? '—' : `${score}%`}</span>
                </div>
                <div>
                  <span className="label">Held now</span>
                  <span className="stat">{held ? money(charge.amount) : '—'}</span>
                </div>
              </div>

              {paywalled ? (
                <div className="locked">
                  <span className="lock-mark">Locked</span>
                  <p className="locked-copy">
                    New message from @jules. Held is waiting for {money(charge.amount)} over Fiber. It is not in
                    your inbox yet.
                  </p>
                  <p className="locked-preview">“Hey Maya — I love your onboarding work…”</p>
                  {charge.invoiceAddress ? (
                    <div className="live-invoice">
                      <span className="label">Fiber testnet invoice · {money(charge.amount)}</span>
                      <code>{charge.invoiceAddress}</code>
                      <div className="held-actions">
                        <button className="btn btn-ghost btn-sm" type="button" onClick={copyInvoice}>
                          {copied ? 'Copied' : 'Copy invoice address'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {held ? (
                <div className="delivered">
                  <div className="delivered-head">
                    <span className="pill pill-held">Held {money(charge.amount)}</span>
                    <span className="muted tiny">Fiber payment settled</span>
                  </div>
                  <p className="delivered-message">
                    Hey Maya — I love your onboarding work. Would you look at my portfolio before I apply?
                  </p>
                  <textarea
                    className="textarea textarea-sm"
                    rows={3}
                    placeholder="Reply in your normal DM voice. The reply claims the payment."
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <div className="held-actions">
                    <button className="btn btn-primary btn-sm" type="button" onClick={sendReply} disabled={!draft.trim() || Boolean(busyAction)}>
                      {busyAction === 'reply' ? 'Releasing payment…' : `Send reply · claim ${money(charge.amount)}`}
                    </button>
                    <button className="btn btn-ghost btn-sm" type="button" onClick={simulateGhost} disabled={Boolean(busyAction)}>
                      {busyAction === 'refund' ? 'Refunding over Fiber…' : 'Simulate missed reply → refund'}
                    </button>
                  </div>
                </div>
              ) : null}

              {answered ? (
                <div className="delivered">
                  <div className="delivered-head">
                    <span className="pill pill-answered">Answered</span>
                    <span className="muted tiny">{money(charge.amount)} released</span>
                  </div>
                  <div className="reply-block">
                    <p className="eyebrow">Your reply</p>
                    <p>{charge.reply}</p>
                  </div>
                </div>
              ) : null}

              {refunded ? (
                <div className="delivered">
                  <div className="delivered-head">
                    <span className="pill pill-refunded">Refunded</span>
                    <span className="muted tiny">
                      {money(charge.amount + charge.penalty)} back · bond {money(creator?.bond ?? 117)}
                    </span>
                  </div>
                  <p className="settled-note">
                    The window closed with no reply. The payment and the bond penalty were returned over Fiber
                    in a reverse payment from the creator node.
                  </p>
                </div>
              ) : null}

              {answered || refunded ? (
                <div className="held-actions" style={{ marginTop: 14 }}>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={startCharge} disabled={Boolean(busyAction)}>
                    Start another live charge
                  </button>
                </div>
              ) : null}
            </div>
            <footer className="phone-foot">
              <span className="muted tiny">The message is delivered only after Fiber payment settles.</span>
              <span className="mono tiny">FiberRpcRail · get_invoice</span>
            </footer>
          </section>
        </div>
      )}
      {charge ? (
        <p className="live-footnote muted small">
          Live testnet run · charge <span className="mono">{charge.id}</span> · invoice{' '}
          <span className="mono">{shortHash(charge.invoiceId)}</span>. Payments are testnet <code>Fibt</code>;
          the demo payer is funded from the CKB testnet faucet and capped daily.
        </p>
      ) : null}
    </main>
  )
}
