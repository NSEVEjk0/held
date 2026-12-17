import { useEffect, useState } from 'react'
import { advanceClock, resetDemo, tick, useHeld } from './lib/store'
import HomePage from './pages/Home'
import FlowPage from './pages/Flow'
import ApiPage from './pages/ApiDocs'
import PayPage from './pages/Pay'
import ProofPage from './pages/Proof'
import LivePage from './pages/Live'
import Landing from './pages/Landing'
import CreatorPage from './pages/Creator'
import InboxPage from './pages/Inbox'
import ReceiptPage from './pages/Receipt'

function useRoute(): string[] {
  const [hash, setHash] = useState(() => window.location.hash || '#/')
  useEffect(() => {
    const onChange = () => setHash(window.location.hash || '#/')
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const path = hash.replace(/^#/, '').split('?')[0]
  return path.split('/').filter(Boolean)
}

export function go(path: string): void {
  window.location.hash = path
}

function Logo() {
  return (
    <a className="logo" href="#/" aria-label="Held home">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect x="1.5" y="1.5" width="25" height="25" rx="8" fill="var(--green)" />
        <path
          d="M9 12.5h10M9 15.5h6"
          stroke="#f7f5f0"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="19" cy="15.5" r="1.6" fill="#f7f5f0" />
      </svg>
      <span>Held</span>
    </a>
  )
}

function Nav() {
  return (
    <header className="nav">
      <div className="wrap nav-inner">
        <Logo />
        <nav className="nav-links" aria-label="Main">
          <a href="#/live">Live</a>
          <a href="#/flow">Preview</a>
          <a href="#/api">API</a>
          <a href="#/proof">Proof</a>
          <a href="#/console">Console</a>
        </nav>
        <a className="wallet" href="/held-extension.zip" download>
          <span className="wallet-dot" />
          Download plugin
        </a>
      </div>
    </header>
  )
}

function DemoBar() {
  const [open, setOpen] = useState(false)
  return (
    <div className={`demo-bar ${open ? 'is-open' : ''}`}>
      {open && (
        <div className="demo-panel">
          <p className="demo-title">Settlement clock</p>
          <p className="demo-copy">
            Guarantees settle against a clock. Move it forward to watch a missed reply refund itself and
            charge the creator's bond.
          </p>
          <div className="demo-actions">
            <button className="btn btn-ghost btn-sm" onClick={() => advanceClock(3_600_000)}>
              +1 hour
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => advanceClock(86_400_000)}>
              +24 hours
            </button>
            <button className="btn btn-quiet btn-sm" onClick={() => resetDemo()}>
              Reset
            </button>
          </div>
        </div>
      )}
      <button className="demo-toggle" onClick={() => setOpen((value) => !value)}>
        {open ? 'Close clock controls' : 'Clock controls'}
      </button>
    </div>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div>
          <Logo />
          <p className="footer-copy">
            The paywall between your DMs and strangers. A browser-extension plugin and API for creators
            on X and Instagram.
          </p>
        </div>
        <p className="footer-note">
          CKB testnet live · the Live page settles real testnet Fibt through the FiberRpcRail gateway. The
          preview flow runs the same state machine in your browser. No real money moves on testnet.
        </p>
      </div>
    </footer>
  )
}

export default function App() {
  const segments = useRoute()
  const { creators, escrows } = useHeld()
  const isConsole =
    segments[0] === 'console' ||
    segments[0] === 'c' ||
    segments[0] === 'inbox' ||
    segments[0] === 'r'

  useEffect(() => {
    const interval = window.setInterval(tick, 15_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [segments.join('/')])

  let page
  if (segments[0] === 'live') {
    page = <LivePage />
  } else if (segments[0] === 'proof') {
    page = <ProofPage />
  } else if (segments[0] === 'flow') {
    page = <FlowPage />
  } else if (segments[0] === 'api') {
    page = <ApiPage />
  } else if (segments[0] === 'pay' && segments[1]) {
    page = <PayPage id={segments[1]} />
  } else if (segments[0] === 'console') {
    page = <Landing />
  } else if (segments[0] === 'c' && segments[1]) {
    const creator = creators.find((item) => item.handle === segments[1])
    if (!creator) {
      page = (
        <main className="wrap section">
          <h1 className="h2">Creator not found</h1>
          <p className="muted">That page does not exist. <a href="#/">Back home</a>.</p>
        </main>
      )
    } else {
      page = <CreatorPage creator={creator} />
    }
  } else if (segments[0] === 'inbox') {
    page = <InboxPage />
  } else if (segments[0] === 'r' && segments[1]) {
    const escrow = escrows.find((item) => item.id === segments[1])
    page = escrow ? (
      <ReceiptPage escrow={escrow} />
    ) : (
      <main className="wrap section">
        <h1 className="h2">Receipt not found</h1>
        <p className="muted">This receipt does not exist in this browser. <a href="#/">Back home</a>.</p>
      </main>
    )
  } else {
    page = <HomePage />
  }

  return (
    <>
      <Nav />
      {page}
      <Footer />
      {isConsole && <DemoBar />}
    </>
  )
}
