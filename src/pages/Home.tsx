export default function HomePage() {
  return (
    <main>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="kicker">The paywall between your DMs and strangers</p>
            <h1 className="h1">
              Your DMs,
              <br />
              with a paywall.
            </h1>
            <p className="lede">
              Held is a plugin and an API for creators on X and Instagram. Strangers pay to reach you; the
              money is held until you reply. No new inbox, no custody, no ghosting.
            </p>
            <div className="cta-row">
              <a className="btn btn-primary" href="#/flow">
                Try the live flow
              </a>
              <a className="btn btn-ghost" href="#/api">
                Install the plugin
              </a>
              <a className="btn btn-quiet" href="#/demo">
                Watch demo · 2:48
              </a>
            </div>
            <ul className="trust-row">
              <li>Works on your DM page</li>
              <li>Payment held</li>
              <li>Reply or refund</li>
              <li>Fiber testnet verified</li>
            </ul>
          </div>

          <div className="hero-preview" aria-label="A stranger's DM with a Held paywall">
            <div className="preview-window">
              <div className="preview-head">
                <span className="preview-x">X</span>
                <div>
                  <p className="preview-name">@jules</p>
                  <p className="tiny muted">stranger · not in your allowlist</p>
                </div>
                <span className="preview-badge">DM</span>
              </div>
              <div className="preview-thread">
                <div className="preview-bubble">
                  Hey Maya — I love your onboarding work. Would you look at my portfolio before I apply?
                </div>
                <div className="preview-paywall">
                  <p className="eyebrow">Held paywall</p>
                  <p className="preview-paywall-title">$15 held until Maya replies</p>
                  <p className="tiny muted">24h window · no reply → refund + $3 bond penalty</p>
                  <span className="preview-cta">Pay & deliver</span>
                </div>
              </div>
              <p className="preview-foot">Message not delivered to Maya yet.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <h2 className="h2">It sits in the DM path. It is not another inbox.</h2>
          <p className="muted">
            The extension watches the DM surface you already use. Unknown senders hit the paywall; paid
            messages land in the same thread; your normal reply releases the money.
          </p>
        </div>
        <div className="features">
          <article className="feature">
            <span className="feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <path d="M4 6h16v12H4z" />
                <path d="M4 7l8 6 8-6" />
              </svg>
            </span>
            <h3>Native to the platform</h3>
            <p>
              X and Instagram already have the thread. Held plugs into it as a browser extension, so
              creators do not migrate their conversations to a new app.
            </p>
          </article>
          <article className="feature">
            <span className="feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <rect x="4" y="10" width="16" height="10" rx="3" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <h3>Paid, then delivered</h3>
            <p>
              A stranger's message is held behind a paywall. Only after the payment settles does the
              message enter the creator's DM thread.
            </p>
          </article>
          <article className="feature">
            <span className="feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <path d="M12 3v18M5 8h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h11" />
              </svg>
            </span>
            <h3>Held until the reply</h3>
            <p>
              The reply is the claim. If the creator goes quiet past the deadline, the payment returns
              with a penalty out of the creator's bond.
            </p>
          </article>
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <h2 className="h2">Four moves, no new inbox.</h2>
          <p className="muted">The plugin does the charging and the waiting; the creator just replies.</p>
        </div>
        <ol className="steps">
          <li>
            <span className="step-number">1</span>
            <div>
              <h3>A stranger DMs you</h3>
              <p>
                The extension intercepts the message before it reaches your attention and checks the
                sender against your allowlist and past customers.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">2</span>
            <div>
              <h3>Held answers with your price</h3>
              <p>
                The stranger gets a paywall link with your price, reply window, and bond penalty. Nothing
                is delivered yet.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">3</span>
            <div>
              <h3>Payment held, message delivered</h3>
              <p>
                When the payment settles on Fiber, the message appears in your normal thread with the
                clock running.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">4</span>
            <div>
              <h3>Your reply releases it</h3>
              <p>
                Reply in the same DM. The extension sees the outbound message and releases the money. No
                reply in time → refund plus the bond penalty.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className="wrap section">
        <div className="api-split">
          <div>
            <p className="eyebrow">For developers</p>
            <h2 className="h2">The same gateway, one API call.</h2>
            <p className="muted">
              The extension is a thin client. Platforms, agencies, and custom DM tools can call the same
              endpoints: inbound, pay, reply, settle.
            </p>
            <a className="btn btn-ghost" href="#/api">
              API reference →
            </a>
          </div>
          <pre className="code-block">{`POST /v1/inbound
{
  "platform": "x",
  "creatorId": "creator_maya",
  "threadId": "thread_jules",
  "senderId": "stranger_jules",
  "senderHandle": "jules",
  "message": "Can you review my portfolio?"
}

→ 200 {
  "action": "paywall",
  "charge": {
    "status": "paywalled",
    "amount": 15,
    "paymentUrl": "https://held-dm.vercel.app/#/pay/chg_..."
  }
}`}</pre>
        </div>
      </section>

      <section className="wrap section">
        <div className="banner">
          <div>
            <h2 className="h2">Works where creators already are.</h2>
            <p className="muted">
              X and Instagram first through the browser extension. Telegram and a generic webhook are in
              the API reference for other DM surfaces.
            </p>
          </div>
          <div className="platform-row">
            <span className="platform-chip">X</span>
            <span className="platform-chip">Instagram</span>
            <span className="platform-chip is-soft">Telegram</span>
            <span className="platform-chip is-soft">Generic webhook</span>
          </div>
        </div>
      </section>

      <section className="wrap section">
        <div className="banner proof-banner">
          <div>
            <p className="eyebrow" style={{ color: '#a8e2c8' }}>Verified on Fiber testnet</p>
            <h2 className="h2">A real 15 CKB Fiber payment, detected and released by the gateway.</h2>
            <p className="muted">
              Two <code>fnn v0.10.1</code> testnet nodes, a live <code>Fibt</code> channel, a real invoice
              paid over Fiber, and the gateway moving the charge to held and answered.
            </p>
          </div>
          <a className="btn btn-ghost btn-sm" href="#/proof">
            See the testnet proof →
          </a>
        </div>
      </section>

      <section className="wrap section">
        <div className="console-strip card">
          <div>
            <p className="eyebrow">The old demo is still here</p>
            <p className="muted">
              The escrow engine, creator pages, receipts, and the Fiber rail adapter are in the console
              for a deeper look.
            </p>
          </div>
          <a className="btn btn-ghost btn-sm" href="#/console">
            Open the console →
          </a>
        </div>
      </section>
    </main>
  )
}
