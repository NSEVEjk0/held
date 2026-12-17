# Held

**The paywall between your DMs and strangers.**

[![License: MIT](https://img.shields.io/badge/license-MIT-0e6b4f)](LICENSE)
[![Chrome extension](https://img.shields.io/badge/extension-Manifest%20V3-17150f)](#load-the-plugin)
[![Tests](https://img.shields.io/badge/tests-62%20passing-0e6b4f)](#testing)
[![Fiber Network](https://img.shields.io/badge/settlement-Fiber%20%2F%20CKB-c98a3d)](#fiber-network-integration)

Held is a **browser-extension plugin** — an add-on that runs on the X and Instagram DM pages creators already use — plus a **gateway API** that holds a stranger's payment until the creator replies. If the creator ghosts past the reply window, the payment is refunded to the stranger together with a penalty taken from the creator's bond.

Held is **not a new inbox and not a standalone app**. The creator keeps the DM interface they already have; the plugin sits in the thread and makes the reply the settlement.

| | |
| --- | --- |
| **Hosted product interface** | https://held-dm.vercel.app |
| **Live flow (gateway simulator)** | https://held-dm.vercel.app/#/flow |
| **API reference** | https://held-dm.vercel.app/#/api |
| **Demo video** | https://held-dm.vercel.app/#/demo · direct MP4 `/held-demo.mp4` · [repo file](public/held-demo.mp4) |
| **Extension** | [`extension/`](extension/) — Manifest V3, X + Instagram adapters |
| **Gateway API** | [`server/`](server/) — Node reference server with mock and Fiber JSON-RPC rails |

![Held — hosted product interface](docs/landing.png)

## Demo video

[![Watch the Held demo](https://held-dm.vercel.app/demo-poster.jpg)](https://held-dm.vercel.app/#/demo)

A 2 min 40 s walkthrough covering the plugin running on a mock X DM page, the hosted flow (reply release and ghost refund), the gateway API, and the Fiber rail. Watch it at **https://held-dm.vercel.app/#/demo** (direct MP4: https://held-dm.vercel.app/held-demo.mp4), or in the repo at [`public/held-demo.mp4`](public/held-demo.mp4). The video discloses exactly what is real and what is simulated — see [Real vs. simulated](#real-vs-simulated).

## Contents

- [Why Held](#why-held)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Quickstart](#quickstart)
- [Load the plugin](#load-the-plugin)
- [API](#api)
- [Fiber Network integration](#fiber-network-integration)
- [Testing](#testing)
- [Repository layout](#repository-layout)
- [Real vs. simulated](#real-vs-simulated)
- [Roadmap](#roadmap)
- [License](#license)

## Why Held

Paid DMs are already a market, but the promise is unenforced:

- A stranger pays and the creator ghosts. No platform refunds that.
- The platform holds the money, takes a cut, and can reverse a card weeks later.
- Payment processors decide who is allowed to earn — the creators most willing to charge for DMs are the most exposed.

Every existing product fixes checkout and leaves the promise unenforced. Held sits in the DM path and makes the reply the settlement.

## How it works

1. **A stranger DMs the creator.** The plugin observes the thread on X or Instagram. The message is not delivered to the creator yet.
2. **Held answers with the price.** The plugin sends the paywall link into the thread: price, reply window, and bond penalty.
3. **The payment is held.** When the payment settles on Fiber, the message is delivered into the creator's normal thread and the reply clock starts.
4. **The creator replies in the same DM.** The plugin sees the outbound message and releases the held amount to the creator.
5. **No reply by the deadline.** The amount returns to the stranger plus the `bond penalty` from the creator's bond. The creator's promise score counts only settled guarantees.

Allowlisted contacts and returning customers bypass the paywall. Standard messages can be charged immediately without a guarantee.

```mermaid
flowchart LR
  S["Stranger DM"] --> P["Held extension plugin<br/>(X / Instagram DM page)"]
  P --> G["Gateway API<br/>inbound · pay · reply · refund"]
  G --> F["Fiber rail<br/>new_invoice · get_invoice · settle_invoice"]
  F --> C["Held charge"]
  C -->|"payment settled"| D["Message delivered to creator's thread"]
  D -->|"creator replies"| R["Release to creator"]
  C -->|"deadline passes"| X["Refund + bond penalty"]
```

## Architecture

```mermaid
flowchart TB
  subgraph Client["Creator's browser"]
    EXT["extension/<br/>Manifest V3 · content script · X + Instagram adapters"]
    MOCK["public/dm-demo.html<br/>mock X DM page for testing"]
  end
  subgraph Hosted["Hosted interface (React + Vite)"]
    HOME["#/ home"]
    FLOW["#/flow simulator"]
    APIREF["#/api reference"]
    PAY["#/pay/:id checkout"]
    CONSOLE["#/console legacy escrow demo"]
  end
  subgraph Server["server/ (Node)"]
    GATEWAY["index.mjs — gateway HTTP API"]
    STATE["src/lib/gateway.ts<br/>shared pure state machine"]
    RAILS["fiber.mjs — MockFiberRail / FiberRpcRail"]
  end
  EXT -->|"HTTPS + bearer key"| GATEWAY
  GATEWAY --> STATE
  GATEWAY --> RAILS
  RAILS -->|"JSON-RPC"| FNN["Fiber node (FNN)"]
  FLOW --> STATE
  PAY --> GATEWAY
```

The hosted flow uses the same pure state machine (`src/lib/gateway.ts`) as the gateway API, so the simulator and the plugin cannot drift apart.

```mermaid
stateDiagram-v2
  [*] --> paywalled: POST /v1/inbound (stranger)
  [*] --> delivered: sender on allowlist / returning customer
  paywalled --> held: POST /v1/charges/:id/pay or Fiber invoice Paid
  held --> answered: POST /v1/charges/:id/reply
  held --> declined: POST /v1/charges/:id/decline
  held --> refunded: deadline passed / POST /v1/charges/:id/refund
  answered --> [*]
  declined --> [*]
  refunded --> [*]
```

![Hosted flow simulator](docs/flow.png)

## Quickstart

**Requirements:** Node.js 20+ (tested on Node 22), npm, and Chromium or Google Chrome for the extension and browser tests.

```sh
npm install

# Terminal 1 — gateway API on http://localhost:8787
npm run api

# Terminal 2 — hosted app on http://localhost:5173
npm run dev
```

Then open:

- **http://localhost:5173/#/flow** — the gateway flow simulator
- **http://localhost:5173/#/api** — API reference and Fiber setup notes
- **http://localhost:5173/dm-demo.html** — mock X DM page for testing the extension

The local demo API key is `held_demo_key`. The server starts on `MockFiberRail`; point `FIBER_RPC_URL` at a Fiber node to switch to `FiberRpcRail`.

### Environment

Copy `.env.example` values into your shell (the reference server reads `process.env`; it does not load `.env` automatically):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | Gateway API port |
| `HELD_PUBLIC_URL` | `http://localhost:5173` | Base URL used for payment links in mock invoices |
| `HELD_API_KEY` | `held_demo_key` | Bearer token for authenticated endpoints |
| `FIBER_RPC_URL` | unset | Set to an FNN JSON-RPC endpoint to enable `FiberRpcRail`; unset uses `MockFiberRail` |
| `FIBER_CURRENCY` | `Fibt` | Fiber currency for invoices (testnet `Fibt`) |

## Load the plugin

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select the `extension/` folder.
3. Open the extension popup and confirm the API URL (`http://localhost:8787`) and API key (`held_demo_key`).
4. Open **http://localhost:5173/dm-demo.html** (or X Messages / Instagram Direct with the API and node running) and press **Stranger sends a DM**.

The plugin locks the incoming message, inserts the paywall card, sends the paywall through the composer, and unlocks the message once the demo payment settles. The creator's reply in the composer releases the held amount. Platform selectors live in `extension/adapters.js`; they are isolated so DOM changes on X or Instagram only require adapter updates.

![The plugin on the mock X DM page](docs/extension.png)

## API

Authenticated endpoints require `Authorization: Bearer <HELD_API_KEY>`; `/v1/pay/:id` and the Fiber webhook are public.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/v1/inbound` | A platform/plugin reports a stranger DM. Returns `paywall` (creates a charge), `delivered` (allowlisted/returning), or `blocked`. Never delivers an unpaid stranger message. |
| `GET` | `/v1/pay/:id` | Public checkout lookup for a charge (amount, status, creator). |
| `POST` | `/v1/pay/:id/pay` | Demo checkout settlement for the mock rail. In production this is the Fiber invoice settlement webhook. |
| `POST` | `/v1/charges/:id/pay` | Mark a `paywalled` charge as `held`; starts the reply window and delivers the message. |
| `POST` | `/v1/charges/:id/reply` | Creator replied — releases the held amount. Reply text is the release proof. |
| `POST` | `/v1/charges/:id/decline` | Creator declines — refunds the amount with no penalty. |
| `POST` | `/v1/charges/:id/refund` | Deadline passed — refunds amount + bond penalty; updates bond and promise score. |
| `POST` | `/v1/webhooks/fiber` | Fiber invoice event. A `Paid` invoice settles the matching charge. |
| `GET` | `/v1/charges` | List charges for the authenticated creator (`?creatorId=`). |
| `GET` / `PUT` | `/v1/creators/:id` | Read or update price, window, penalty, bond, allowlist and auto-delivery settings. |
| `GET` | `/health` | Service health and active rail name. |

Example:

```sh
curl -X POST http://localhost:8787/v1/inbound \
  -H "authorization: Bearer held_demo_key" \
  -H "content-type: application/json" \
  -d '{
    "platform": "x",
    "creatorId": "creator_maya",
    "threadId": "thread_jules",
    "senderId": "stranger_jules",
    "senderHandle": "jules",
    "message": "Would you look at my portfolio before I apply?"
  }'
```

```json
{
  "action": "paywall",
  "reply": "Maya Okonkwo charges $15 for a guaranteed reply. Pay to deliver this message.",
  "charge": {
    "id": "chg_…",
    "status": "paywalled",
    "amount": 15,
    "penalty": 3,
    "invoiceId": "inv_…",
    "paymentUrl": "http://localhost:5173/#/pay/chg_…"
  }
}
```

## Fiber Network integration

`server/fiber.mjs` defines one rail interface with two implementations:

| Rail | When it runs | Behaviour |
| --- | --- | --- |
| `MockFiberRail` | Default — hosted demo and local testing | Creates an invoice object and settles it from the demo checkout. No real funds move. |
| `FiberRpcRail` | Enabled when `FIBER_RPC_URL` is set | Calls a Fiber node's JSON-RPC endpoint (default `http://127.0.0.1:8227`) using `new_invoice`, `get_invoice`, and `settle_invoice`; currency is `Fibt` on testnet. Amounts are sent as hex shannons (`1 unit = 100,000,000 shannons`). |

```js
// FiberRpcRail — server/fiber.mjs
new_invoice    { amount: "0xf4240", currency: "Fibt", description: "Held: Maya reply", expiry: 3600 }
get_invoice    { payment_hash }
settle_invoice { payment_hash, payment_preimage }
```

The gateway lifecycle:

1. `POST /v1/inbound` creates a charge and a Fiber invoice through the active rail; the message is **not** delivered.
2. A paid invoice (`POST /v1/webhooks/fiber` with `status: "Paid"`, or `/v1/charges/:id/pay` in the reference flow) flips the charge to `held`, starts the reply window, and delivers the message to the creator's thread.
3. `POST /v1/charges/:id/reply` is the release proof; `decline` refunds with no penalty; `refund` returns the amount plus the creator's bond penalty.

Production notes: the charge must only become `held` after the Fiber invoice reports `Paid`; verify webhook signatures; keep the API key, Fiber node credentials and webhook secrets server-side; replace the in-memory `Map` store with a database; move bond custody to a contract or a custody provider.

## Testing

| Command | Coverage |
| --- | --- |
| `npm test` | **32 unit tests** (19 escrow + 13 gateway state machine) with Vitest |
| `npm run build` | TypeScript type-check (`tsc --noEmit`) + production Vite build |
| `npm run e2e` | **20 browser checks** — home, gateway flow (pay → reply release, ghost refund), API page, mock DM page, legacy console label |
| `npm run extension:test` | **10 extension checks** — loads the unpacked plugin in Chromium and drives stranger → locked → paywall sent → paid → reply → released |

Browser checks need a local Chromium/Chrome binary. They default to common system paths; override with `CHROME_PATH=/path/to/chrome`.

```sh
# Terminal 1 — API on :8787 (needed by extension:test)
npm run api

# Terminal 2 — app on :5173 (needed by extension:test)
npm run dev

# Terminal 3 — e2e against a production preview on :5180, then extension checks
npm run build
npx vite preview --port 5180 --host 127.0.0.1 &
npm run e2e
npm run extension:test
```

CI runs `npm ci`, `npm test`, and `npm run build` on every push (`.github/workflows/ci.yml`).

## Repository layout

| Path | What it is |
| --- | --- |
| `extension/` | Manifest V3 plugin. `content.js` observes the DM surface, injects the paywall, polls the charge and releases on reply; `adapters.js` holds X, Instagram and mock selectors; `background.js` talks to the API with a local fallback; `popup.html`/`popup.js` configure the plugin. |
| `server/index.mjs` | Reference gateway HTTP API: inbound, pay, reply, decline, refund, Fiber webhook, creator settings. In-memory store. |
| `server/fiber.mjs` | `MockFiberRail` and `FiberRpcRail` behind one interface. |
| `public/dm-demo.html` | Mock X DM page for exercising the plugin without touching a real account. |
| `public/held-demo.mp4`, `public/demo-poster.jpg` | Demo video and poster, served by the hosted site at `/held-demo.mp4` and the `#/demo` page. |
| `src/lib/gateway.ts` | Pure gateway state machine shared by the hosted flow and the API (`gateway.test.ts`). |
| `src/lib/escrow.ts` | Legacy escrow engine retained for the `#/console` demo (`escrow.test.ts`). |
| `src/pages/` | `Home`, `Demo`, `Flow`, `ApiDocs`, `Pay`, and the legacy console pages (`Landing`, `Creator`, `Inbox`, `Receipt`). |
| `scripts/` | `e2e.mjs` (20 checks) and `extension-test.mjs` (10 checks). |
| `docs/` | Product screenshots. |
| `SUBMISSION.md` | Concise project brief for the Fiber Network "Show Me the Use Case" Product Hackathon. |

## Real vs. simulated

| | |
| --- | --- |
| **Real, working code** | Manifest V3 plugin for X and Instagram DMs (demonstrated end-to-end on the mock X DM page) · gateway API and shared gateway state machine · HTTP endpoints for inbound, pay, reply, decline, refund, Fiber webhook · `FiberRpcRail` implementation (`new_invoice`, `get_invoice`, `settle_invoice`) · 62 automated checks |
| **Simulated and disclosed** | Hosted flow and extension demo settle charges through `MockFiberRail`; the hosted flow uses an in-browser ledger; the API uses an in-memory store · `FiberRpcRail` is not connected to a live FNN node in the hosted demo · platform adapters are tested against the mock page, not live X/Instagram DOM |
| **No real funds** | No real funds move in the hosted demo or extension demo. |

## Roadmap

- **Weeks 1–4:** connect the gateway to a live Fiber node on `Fibt` testnet, verify webhooks, settle real invoices; ship the plugin beta to the first 10–20 creators.
- **Months 2–3:** hosted gateway (creators don't run a node), creator onboarding, bond management, public promise scores, adapter maintenance.
- **Months 4–6:** additional DM surfaces, dispute and bond marketplace, revenue sharing on settled guarantees.

## License

MIT — see [LICENSE](LICENSE). Built for the Fiber Network "Show Me the Use Case" Product Hackathon (2026).
