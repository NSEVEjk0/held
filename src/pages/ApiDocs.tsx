const ENDPOINTS = [
  ['POST', '/v1/inbound', 'A platform sends a stranger DM. Returns allow / paywall / blocked and creates a charge.'],
  ['POST', '/v1/charges/:id/pay', 'The payment rail settles. Starts the reply clock and delivers the message.'],
  ['POST', '/v1/charges/:id/reply', 'The creator replied in the DM. Releases the held amount.'],
  ['POST', '/v1/charges/:id/decline', 'The creator declines. Refunds the amount with no penalty.'],
  ['POST', '/v1/charges/:id/refund', 'The deadline passed. Refunds the amount plus the bond penalty.'],
  ['POST', '/v1/webhooks/fiber', 'Fiber invoice event. Settles the matching charge.'],
  ['GET', '/v1/charges', 'List charges for the authenticated creator.'],
  ['GET', '/v1/creators/:id', 'Read price, window, penalty, bond, and allowlist.'],
]

export default function ApiPage() {
  return (
    <main className="wrap section api-page">
      <div className="api-head">
        <p className="eyebrow">Held API · v1</p>
        <h1 className="h2">The gateway is the product.</h1>
        <p className="lede">
          The extension on X and Instagram is one client. Any DM tool, agency, or platform can put the
          same paywall in front of its inbox with these endpoints.
        </p>
        <div className="api-meta">
          <span className="mono">Base URL</span>
          <span className="mono api-base">http://localhost:8787</span>
          <span className="muted tiny">Local reference server · Fiber rail adapter included</span>
        </div>
      </div>

      <section className="api-section">
        <h2 className="h3">Endpoints</h2>
        <div className="endpoint-list">
          {ENDPOINTS.map(([method, path, copy]) => (
            <div className="endpoint" key={`${method}-${path}`}>
              <span className={`method method-${method.toLowerCase()}`}>{method}</span>
              <span className="mono endpoint-path">{path}</span>
              <span className="muted small">{copy}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="api-section">
        <h2 className="h3">Inbound a stranger DM</h2>
        <p className="muted">
          The plugin sends the message to Held instead of the creator's inbox. A stranger gets a paywall;
          an allowlisted contact or a returning customer is delivered.
        </p>
        <pre className="code-block">{`curl -X POST http://localhost:8787/v1/inbound \\
  -H "authorization: Bearer held_demo_key" \\
  -H "content-type: application/json" \\
  -d '{
    "platform": "x",
    "creatorId": "creator_maya",
    "threadId": "thread_jules",
    "senderId": "stranger_jules",
    "senderHandle": "jules",
    "message": "Can you review my portfolio?"
  }'

{
  "action": "paywall",
  "reply": "Maya Okonkwo charges $15 for a guaranteed reply. Pay to deliver this message.",
  "charge": {
    "id": "chg_...",
    "status": "paywalled",
    "amount": 15,
    "penalty": 3,
    "invoiceId": "inv_...",
    "paymentUrl": "http://localhost:5173/#/pay/chg_..."
  }
}`}</pre>
      </section>

      <section className="api-section">
        <h2 className="h3">The reply is the release</h2>
        <p className="muted">
          The extension watches the creator's outbound DM. When it sees a reply in the charged thread, it
          calls the release endpoint; the reply text is the proof of delivery.
        </p>
        <pre className="code-block">{`POST /v1/charges/chg_.../reply
{ "text": "Send me the portfolio link and I'll mark it up." }

→ 200 { "charge": { "status": "answered", "delivered": true } }

POST /v1/charges/chg_.../refund
→ 200 { "charge": { "status": "refunded" } }`}</pre>
      </section>

      <section className="api-section">
        <h2 className="h3">The browser extension</h2>
        <p className="muted">
          The X and Instagram adapter is a Manifest V3 extension. It runs on the creator's DM page,
          injects the Held panel, sends the paywall through the platform composer, and polls the charge
          until it is paid.
        </p>
        <p>
          <a className="btn btn-ghost btn-sm" href="/held-extension.zip" download>
            Download held-extension.zip ↓
          </a>
        </p>
        <ol className="api-steps">
          <li>Download <span className="mono">held-extension.zip</span> and unzip it.</li>
          <li>Open <span className="mono">chrome://extensions</span> and enable Developer mode.</li>
          <li>Choose <strong>Load unpacked</strong> and select the unzipped <span className="mono">held-extension/</span> folder.</li>
          <li>Open the popup and set the API URL and API key. The local API key is <span className="mono">held_demo_key</span>.</li>
          <li>Open X Messages or Instagram Direct. In a thread, the Held panel appears on the current conversation.</li>
        </ol>
        <p className="muted small">
          The extension includes a mock DM page at <span className="mono">/dm-demo.html</span> so the flow
          can be tested without touching a real account. Selectors for X and Instagram are isolated in
          <span className="mono"> extension/adapters.js</span> for easy maintenance.
        </p>
      </section>

      <section className="api-section">
        <h2 className="h3">Fiber settlement</h2>
        <p className="muted">
          Held uses Fiber's payment channels for the held funds. The server ships with a preview rail for
          browser checks and a JSON-RPC rail for a real Fiber node. The RPC rail powers the hosted Live page
          and is verified against Fiber testnet nodes (FNN v0.10.1): invoice creation, automatic Paid
          detection, release on reply and reverse Fiber refunds.{' '}
          <a className="link-quiet" href="#/proof">See the testnet proof →</a>
        </p>
        <pre className="code-block">{`// FNN JSON-RPC, testnet
new_invoice {
  amount: "0x..."   // shannons, hex u128
  currency: "Fibt"
  description: "Held: Maya guaranteed reply"
  expiry: 3600
}

settle_invoice {
  payment_hash: "0x...",
  payment_preimage: "0x..."
}

// The charge only becomes "held" and delivered after the invoice is Paid.
// No reply by the deadline -> refund + bond penalty from the creator's escrow.`}</pre>
        <p className="muted small">
          Set <span className="mono">FIBER_RPC_URL=http://127.0.0.1:8227</span>,
          <span className="mono"> FIBER_CURRENCY=Fibt</span> and
          <span className="mono"> FIBER_SHANNONS_PER_UNIT</span> and
          <span className="mono"> FIBER_PAYER_RPC_URL</span> to run the live testnet flow. Without them the
          server uses the preview rail so local checks run without a channel.
        </p>
      </section>

      <section className="api-section">
        <h2 className="h3">Run it</h2>
        <pre className="code-block">{`npm install
npm run api      # http://localhost:8787
npm run dev      # http://localhost:5173

# local API key
authorization: Bearer held_demo_key`}</pre>
        <p className="muted small">
          The reference server persists creators and charges when <span className="mono">HELD_DATA_PATH</span> is set,
          supports per-creator API keys, signed Fiber webhooks, idempotency keys and rate limiting. The hosted
          live page and flow preview both run the same pure gateway state machine.
        </p>
      </section>
    </main>
  )
}
