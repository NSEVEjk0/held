const CHAPTERS = [
  ['0:00', 'Overview', 'What Held is: a plugin and API, not a new inbox.'],
  ['0:14', 'The problem', 'Paid DMs are a market, but the promise is unenforced.'],
  ['0:30', 'How it works', 'The plugin on the DM page, the gateway, and the Fiber rail.'],
  ['0:53', 'Plugin on a mock X DM page', 'Stranger DM locked → paywall → paid and held → reply releases.'],
  ['1:27', 'Hosted flow simulator', 'Reply releases the payment; ghosting refunds $15 + the $3 bond penalty.'],
  ['1:50', 'Gateway API and Fiber rail', 'Inbound, pay, reply; real 15 CKB Fibt testnet payment verified.'],
  ['2:25', 'Real vs. simulated', 'What is working code (including the verified Fiber testnet run) and what is disclosed as mocked.'],
]

export default function DemoPage() {
  return (
    <main className="wrap section demo-page">
      <div className="demo-head">
        <div>
          <p className="eyebrow">Demo · 2 min 48 s</p>
          <h1 className="h2">See Held in action.</h1>
          <p className="lede">
            The browser-extension plugin running on a mock X DM page, the hosted gateway flow, and the
            Fiber rail — with the real-vs-simulated boundary stated on screen.
          </p>
        </div>
        <div className="demo-actions">
          <a className="btn btn-primary" href="#/flow">
            Try the live flow
          </a>
          <a className="btn btn-ghost" href="/held-demo.mp4" download>
            Download MP4
          </a>
        </div>
      </div>

      <div className="demo-frame">
        <video
          controls
          playsInline
          preload="metadata"
          poster="/demo-poster.jpg"
          aria-label="Held demo video"
        >
          <source src="/held-demo.mp4" type="video/mp4" />
          Your browser does not support embedded video.{' '}
          <a href="/held-demo.mp4">Download the demo MP4</a>.
        </video>
      </div>

      <div className="demo-meta">
        <section className="card demo-chapters-card">
          <p className="eyebrow">Chapters</p>
          <ol className="demo-chapters">
            {CHAPTERS.map(([time, title, copy]) => (
              <li key={time} className="demo-chapter">
                <time>{time}</time>
                <div>
                  <strong>{title}</strong>
                  <p className="muted small">{copy}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <aside className="demo-side">
          <section className="card demo-note">
            <p className="eyebrow">What the demo shows</p>
            <p className="muted">
              The plugin uses the real Manifest V3 content script and the gateway API on a mock X DM page.
              The hosted flow runs the same pure state machine as the API. Reply releases the payment; a
              missed reply window refunds the stranger plus the creator's bond penalty.
            </p>
          </section>
          <section className="card demo-disclosure">
            <p className="eyebrow">Disclosure</p>
            <p className="muted">
              Hosted and extension demo payments settle through <code>MockFiberRail</code>; no real funds
              move in the demo. <code>FiberRpcRail</code> was verified end-to-end against real Fiber
              testnet nodes (FNN v0.10.1) — <a className="link-quiet" href="#/proof">see the testnet proof →</a>
            </p>
          </section>
          <div className="demo-links">
            <a className="btn btn-ghost btn-sm" href="#/api">
              API reference →
            </a>
            <a
              className="btn btn-ghost btn-sm"
              href="https://github.com/NSEVEjk0/held"
              target="_blank"
              rel="noopener noreferrer"
            >
              Source on GitHub →
            </a>
          </div>
        </aside>
      </div>
    </main>
  )
}
