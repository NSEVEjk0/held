const PAYMENT_HASH = '0x11e088e94d55de98383c2f38dd892766ce5af433bf3097a1de5d6f5683c00e5a'
const CHANNEL_ID = '0x430f748e477bc5ce3f00d634ada15201007d37ebfdfd8ef942253543e6eef12f'
const CHANNEL_TX = '0xb04f39a843bbc7eb8f9917ce9f0cb669d459cea1ac7e6314c83bc0f4468b28c8'

const STEPS = [
  ['1', 'Inbound DM → paywalled', 'POST /v1/inbound created Held charge chg_mxrauslx019z5 and called new_invoice on the creator Fiber node. Node returned invoice address and payment hash; get_invoice reported Open.'],
  ['2', 'Fake checkout refused', 'POST /v1/pay/:id/pay returned 409 demo_checkout_disabled — on the real rail the gateway will not mark a charge paid without Fiber settlement.'],
  ['3', 'Real Fiber payment', 'Payer node called send_payment with the invoice address. get_payment reached Success (fee 0x0); the creator node get_invoice flipped Open → Paid.'],
  ['4', 'Gateway detected settlement', 'The invoice watcher saw Paid and moved the charge to held with delivered: true, starting the 24h reply window.'],
  ['5', 'Creator reply releases', 'POST /v1/charges/:id/reply returned answered — the reply is the release proof.'],
  ['6', 'Missed reply → reverse Fiber refund', 'A separate testnet charge was paid and then refunded on the deadline: the creator node paid an 18 CKB refund invoice (15 CKB + 3 CKB bond penalty) back to the payer node (payment 0xe5cfd3f5…4e184b80, Success). Net channel movement: payer +3 CKB, creator −3 CKB; bond 120 → 117.'],
  ['7', 'Hosted Live page on production', 'The /#/live page on held-dm.vercel.app ran the full flow through this gateway: real invoice 0x45828476…3a7940fd paid Success and released on reply, plus a paid invoice and reverse Fiber refund both reaching Success on separate charges.'],
]

export default function ProofPage() {
  return (
    <main className="wrap section proof-page">
      <div className="demo-head">
        <div>
          <p className="eyebrow">Fiber testnet proof · 2026-12-17</p>
          <h1 className="h2">Verified with a real Fiber payment.</h1>
          <p className="lede">
            The gateway was run against two real <code>fnn v0.10.1</code> nodes on CKB testnet with a live{' '}
            <code>Fibt</code> channel. A real 15 CKB invoice was created, paid over Fiber, detected as paid
            by the gateway, and released by a reply.
          </p>
        </div>
        <div className="demo-actions">
          <a
            className="btn btn-primary"
            href="https://github.com/NSEVEjk0/held/blob/main/docs/FIBER_TESTNET_TEST.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            Test write-up →
          </a>
          <a
            className="btn btn-ghost"
            href="https://github.com/NSEVEjk0/held/blob/main/docs/fiber-testnet-evidence.json"
            target="_blank"
            rel="noopener noreferrer"
          >
            Raw evidence JSON
          </a>
        </div>
      </div>

      <div className="proof-grid">
        <section className="card proof-card">
          <p className="eyebrow">Test setup</p>
          <dl className="proof-kv">
            <div><dt>Network</dt><dd>CKB testnet · currency <code>Fibt</code></dd></div>
            <div><dt>Nodes</dt><dd>2 × <code>fnn v0.10.1</code> (payer RPC :8227 · creator/invoice node RPC :8237)</dd></div>
            <div><dt>Channel</dt><dd><code className="proof-hash">{CHANNEL_ID}</code></dd></div>
            <div><dt>Channel state</dt><dd><span className="proof-badge">ChannelReady</span> · opened with 500 CKB from payer</dd></div>
            <div><dt>Channel outpoint</dt><dd><a className="link-quiet" href={`https://pudge.explorer.nervos.org/transaction/${CHANNEL_TX}`} target="_blank" rel="noopener noreferrer">{CHANNEL_TX.slice(0, 18)}…{CHANNEL_TX.slice(-8)} ↗</a></dd></div>
            <div><dt>Invoice</dt><dd>15 CKB (<code>0x59682f00</code> shannons) · <code className="proof-hash">{PAYMENT_HASH}</code></dd></div>
            <div><dt>Gateway rail</dt><dd><code>FiberRpcRail</code> → <code>http://127.0.0.1:8237</code></dd></div>
          </dl>
        </section>

        <section className="card proof-card proof-balances">
          <p className="eyebrow">Balance movement</p>
          <div className="proof-balance-row">
            <div><span className="label">Payer node local</span><strong>390 CKB → 375 CKB</strong></div>
            <div><span className="label">Creator node local</span><strong>10 CKB → 25 CKB</strong></div>
          </div>
          <p className="muted small">
            Exactly 15 CKB (1,500,000,000 shannons) moved over the channel when the invoice settled.
          </p>
          <p className="muted small">
            The hosted <a className="link-quiet" href="#/live">Live page</a> connects to this gateway on CKB
            testnet with a faucet-funded testnet demo payer and a daily cap. The <a className="link-quiet" href="#/flow">preview flow</a> runs
            the same state machine in the browser for instant checks. No real money moves on testnet.
          </p>
        </section>
      </div>

      <section className="card proof-card proof-steps-card">
        <p className="eyebrow">What ran</p>
        <ol className="proof-steps">
          {STEPS.map(([num, title, copy]) => (
            <li key={num} className="proof-step">
              <span className="proof-num">{num}</span>
              <div>
                <strong>{title}</strong>
                <p className="muted small">{copy}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="proof-foot card">
        <div>
          <p className="eyebrow">Try the flow</p>
          <p className="muted small">
            The hosted Live page runs this verified Fiber testnet rail; the browser preview runs the same
            state machine with `MockFiberRail`. The plugin is verified on the mock X DM page; evidence and
            source are in the repository.
          </p>
        </div>
        <div className="demo-links">
          <a className="btn btn-ghost btn-sm" href="#/live">Open the live page →</a>
          <a className="btn btn-ghost btn-sm" href="#/">Home →</a>
          <a
            className="btn btn-ghost btn-sm"
            href="https://github.com/NSEVEjk0/held"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub →
          </a>
        </div>
      </div>
    </main>
  )
}
