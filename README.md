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
| **Live on Fiber testnet** | https://held-dm.vercel.app/#/live |
| **Flow preview** | https://held-dm.vercel.app/#/flow |
| **Fiber testnet proof** | https://held-dm.vercel.app/#/proof |
| **API reference** | https://held-dm.vercel.app/#/api |
| **Demo video** | https://held-walkthrough.vercel.app · [repo page](demo-site/index.html) |
| **Extension** | [`extension/`](extension/) — Manifest V3, X + Instagram adapters |
| **Gateway API** | [`server/`](server/) — Node reference server with mock and Fiber JSON-RPC rails |

![Held — hosted product interface](docs/landing.png)

## Demo video

[![Watch the Held demo](https://held-walkthrough.vercel.app/demo-poster.jpg)](https://held-walkthrough.vercel.app)

A 2 min 48 s walkthrough covering the plugin running on a mock X DM page, the hosted flow (reply release and ghost refund), the gateway API, and the Fiber rail — including the real Fiber testnet verification. It is hosted separately from the product at **https://held-walkthrough.vercel.app** (direct MP4: https://held-walkthrough.vercel.app/held-demo.mp4), with the page source in [`demo-site/`](demo-site/index.html). The video discloses exactly what is real and what is simulated — see [Real vs. simulated](#real-vs-simulated).

## Contents

- [Why Held](#why-held)
- [What Held is, and what it is not](#what-held-is-and-what-it-is-not)
- [How it works](#how-it-works)
- [One message, end to end](#one-message-end-to-end)
- [Architecture](#architecture)
- [Quickstart](#quickstart)
- [Load the plugin](#load-the-plugin)
- [Platform integration and scope](#platform-integration-and-scope)
- [API](#api)
- [Fiber Network integration](#fiber-network-integration)
- [Testing](#testing)
- [Repository layout](#repository-layout)
- [Real vs. simulated](#real-vs-simulated)
- [FAQ](#faq)
- [Roadmap](#roadmap)
- [License](#license)

## Why Held

Paid DMs are already a market, but the promise is unenforced:

- A stranger pays and the creator ghosts. No platform refunds that.
- The platform holds the money, takes a cut, and can reverse a card weeks later.
- Payment processors decide who is allowed to earn — the creators most willing to charge for DMs are the most exposed.

Every existing product fixes checkout and leaves the promise unenforced. Held sits in the DM path and makes the reply the settlement.

## What Held is, and what it is not

**Held is:**

- **A Manifest V3 browser extension installed by the creator.** It runs on the creator's existing X or Instagram web DM page (`x.com`, `twitter.com`, `www.instagram.com`), observes the conversation, injects the paywall card on the creator's side, and detects the creator's reply.
- **A gateway API.** It tracks each charge, creates and monitors the Fiber invoice, keeps an unpaid stranger message locked, delivers it once settlement is confirmed, and releases funds when the creator replies.
- **A hosted web interface** at https://held-dm.vercel.app with the flow preview, API reference, escrow console, and Fiber testnet proof.

**Held is not:**

- **A standalone inbox or messaging app.** Creators keep the DM interface they already use; no conversations are migrated.
- **Something the stranger has to install.** The sender needs no extension, account, or code. They receive a paywall message with a payment link in the existing DM thread and complete payment on a public checkout page.
- **An official X or Instagram API integration.** Held does not use platform OAuth, messaging APIs, or stored platform credentials. It operates through content-script adapters on the creator's logged-in web session.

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

## One message, end to end

| Step | Creator side | Stranger side | Gateway / Fiber |
| --- | --- | --- | --- |
| 1. Stranger sends a DM | The extension sees the inbound message in the thread and calls `POST /v1/inbound`. The message is held in the gateway and locked in the creator's view. | The sender has written a normal DM; nothing is required of them yet. | Charge is created as `paywalled`; a Fiber invoice is created on the creator's node (`new_invoice`) and attached to the charge. |
| 2. Paywall is sent | The extension sends the paywall message through the creator's own composer into the thread. | The stranger sees a message in the thread from the creator's account with the price, reply window, and bond terms, plus a payment link. This is a thread message, not a native platform popup — Held cannot alter X or Instagram's UI for users who do not have the extension. | Charge remains `paywalled`; the stranger's original message is not delivered to the creator's inbox view yet. |
| 3. Stranger pays | — | The stranger opens the public checkout page (`/#/pay/:id`), which shows the price, reply window, bond penalty, and terms. No account or code is needed. | On the live page the payer settles the Fiber invoice on testnet and the gateway polls `get_invoice` until it reports `Paid`. The browser preview uses the same state machine with `MockFiberRail`. |
| 4. Settlement | The message is delivered into the creator's normal thread and the reply clock starts. | The stranger's message is delivered once payment is confirmed. | Charge moves `paywalled → held` with `delivered: true` and a deadline (`FIBER_POLL_MS`). |
| 5. Creator replies | The creator replies normally in the same thread. The extension sees the outbound reply and calls `POST /v1/charges/:id/reply`. | The stranger receives the reply. | Charge moves `held → answered`; the held amount is released to the creator. |
| 6. No reply by deadline | The reply window expires. | The stranger receives the full amount back plus the creator's bond penalty. | Charge moves `held → refunded` and the creator's bond and promise score update. On the real rail the gateway sends a **reverse Fiber payment** from the creator node to the payer's refund invoice (verified on CKB testnet, including the bond penalty). |

**Variations:** allowlisted contacts and returning customers are delivered immediately with no charge. The creator can also offer a standard paid tier (`standardPrice`) that delivers immediately without a guarantee. A decline refunds the payment without a penalty.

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

The hosted flow uses the same pure state machine (`src/lib/gateway.ts`) as the gateway API, so the live page, preview and plugin cannot drift apart. The hosted app also publishes the real Fiber testnet runs at `/#/proof`.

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
| `FIBER_SHANNONS_PER_UNIT` | `100000000` | Shannons per Held price unit for real Fiber invoices (1 CKB per unit on testnet demo) |
| `FIBER_POLL_MS` | `2000` | Invoice polling interval on the real rail |
| `FIBER_PAYER_RPC_URL` | unset | Optional payer node RPC for the hosted testnet demo checkout/refund; omit in production |
| `FIBER_DEMO_DAILY_LIMIT_UNITS` | `150` | Daily cap for the testnet demo payer (price units) |
| `FIBER_WEBHOOK_SECRET` | unset | When set, `/v1/webhooks/fiber` requires `x-held-signature` HMAC-SHA256 hex |
| `HELD_DATA_PATH` | unset | JSON file path for persisted creators/charges; unset = in-memory |
| `HELD_CREATOR_KEYS` | unset | JSON map `creatorId -> key` for per-creator API keys |
| `HELD_API_KEYS` | unset | Extra comma-separated global bearer keys |
| `HELD_RATE_LIMIT_PER_MIN` | `180` | Per-IP `/v1` request limit per minute |
| `HELD_SCHEDULER_MS` | `15000` | Deadline scheduler interval for automatic refunds |

## Load the plugin

1. Open `chrome://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select the `extension/` folder.
3. Open the extension popup and confirm the API URL (`http://localhost:8787`) and API key (`held_demo_key`).
4. Open **http://localhost:5173/dm-demo.html** (or X Messages / Instagram Direct with the API and node running) and press **Stranger sends a DM**.

The plugin locks the incoming message, inserts the paywall card, sends the paywall through the composer, and unlocks the message once the demo payment settles. The creator's reply in the composer releases the held amount. Platform selectors live in `extension/adapters.js`; they are isolated so DOM changes on X or Instagram only require adapter updates.

![The plugin on the mock X DM page](docs/extension.png)

## Platform integration and scope

**How the plugin attaches to X and Instagram**

- `extension/manifest.json` registers content scripts for `https://x.com/*`, `https://twitter.com/*`, `https://www.instagram.com/*`, and the hosted/mock test pages.
- `extension/adapters.js` isolates the DOM selectors for X Messages, Instagram Direct, and the mock page: how to find thread messages, read inbound/outbound direction, obtain the sender handle, and locate the composer.
- `extension/content.js` observes the thread, locks unknown inbound messages, injects the paywall card, sends the paywall through the creator's composer, polls the charge while payment is open, and releases on the creator's outbound reply.
- `extension/background.js` calls the gateway API with the configured base URL and key and keeps a local fallback charge when the API is offline.

**Requirements and limits**

- Runs in the creator's browser on the web DM pages while logged into X or Instagram. It does not cover the X/Instagram mobile apps, and no platform password or OAuth token is read or stored.
- The extension must be installed and the gateway (local reference server or a hosted gateway) must be running for paywalls to be enforced. Without both, DMs behave normally.
- DOM-based adapters depend on each platform's markup and require maintenance when X or Instagram change their interfaces. Automated interaction through a platform's web UI may also be subject to that platform's terms; validate with each platform before a broad rollout.
- **Validation status:** the extension is exercised end-to-end in Chromium against `public/dm-demo.html` (a mock X DM page) by `scripts/extension-test.mjs`. The X and Instagram adapters are implemented from the same adapter interface but have not been tested against live X/Instagram accounts in this repository.
- The gateway API itself is platform-agnostic: any DM tool or platform backend can call the same endpoints directly (`/v1/inbound`, `/v1/charges/:id/pay|reply|decline|refund`, `/v1/webhooks/fiber`).

## API

Authenticated endpoints require `Authorization: Bearer <HELD_API_KEY>`; `/v1/pay/:id` and the Fiber webhook are public.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/v1/inbound` | A platform/plugin reports a stranger DM. Returns `paywall` (creates a charge), `delivered` (allowlisted/returning), or `blocked`. Never delivers an unpaid stranger message. |
| `GET` | `/v1/pay/:id` | Public checkout lookup for a charge (amount, status, creator). |
| `POST` | `/v1/pay/:id/pay` | Checkout settlement. Mock rail marks the preview invoice paid; real rail settles the Fiber invoice (via configured testnet payer node for the demo, or by external payment + `get_invoice` polling). |
| `POST` | `/v1/charges/:id/pay` | Mark a `paywalled` charge as `held`; starts the reply window and delivers the message. |
| `POST` | `/v1/charges/:id/reply` | Creator replied — releases the held amount. Reply text is the release proof. |
| `POST` | `/v1/charges/:id/decline` | Creator declines — refunds the amount with no penalty. |
| `POST` | `/v1/charges/:id/refund` | Deadline passed — refunds amount + bond penalty and updates bond/promise score. Real rail sends a reverse Fiber payment from the creator node to `refundInvoice` (or the demo payer node); `simulateDeadline` available with the demo payer. |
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
| `FiberRpcRail` | Enabled when `FIBER_RPC_URL` is set | Calls a Fiber node (FNN v0.10.x) JSON-RPC endpoint using `new_invoice`, `get_invoice`, and `settle_invoice`; currency is `Fibt` on testnet. **Verified end-to-end on Fiber testnet** — see [Real Fiber testnet integration test](docs/FIBER_TESTNET_TEST.md). |

```js
// FiberRpcRail — server/fiber.mjs (FNN v0.10.x JSON-RPC)
new_invoice    { amount: "0x59682f00", currency: "Fibt", description: "Held: Maya reply", expiry: "0xe10" }
get_invoice    { payment_hash }
settle_invoice { payment_hash, payment_preimage }
```

Amounts are hex shannons. `FIBER_SHANNONS_PER_UNIT` maps a Held price unit to shannons (default `100,000,000`, i.e. 1 CKB per price unit on testnet demo). Expiry is a hex quantity string, and the payment hash is read from `result.invoice.data.payment_hash`.

The gateway lifecycle on the real rail:

1. `POST /v1/inbound` creates a charge and calls `new_invoice` on the Fiber node; the response includes `charge.invoiceId` (payment hash) and `charge.invoiceAddress` (the `fibt1…` invoice to pay); the message is **not** delivered.
2. The gateway polls `get_invoice` every `FIBER_POLL_MS` (default 2000 ms). When the invoice reports `Paid`, the charge flips to `held`, the reply window starts, and the message is delivered to the creator's thread. The manual demo checkout (`/v1/pay/:id/pay`, `/v1/charges/:id/pay`) is **disabled** on the real rail — only real Fiber settlement can mark a charge paid.
3. `POST /v1/charges/:id/reply` is the release proof; `decline` refunds with no penalty; `refund` returns the amount plus the creator's bond penalty.

### Verified on Fiber testnet

On 2026-12-17 the gateway was run against two real `fnn v0.10.1` nodes on CKB testnet with a live `Fibt` channel: a real 15 CKB invoice was created through `POST /v1/inbound`, paid from the payer node, detected as `Paid` by the gateway, moved to `held` + `delivered`, and released by a reply (`answered`). Channel balances moved by exactly 15 CKB.

- **Channel:** `0x430f748e477bc5ce3f00d634ada15201007d37ebfdfd8ef942253543e6eef12f`
- **Payment hash:** `0x11e088e94d55de98383c2f38dd892766ce5af433bf3097a1de5d6f5683c00e5a`
- **Reverse refund payment:** `0xe5cfd3f50dbc5ca4836246d464994ec676c4fd2c21fa9991e84a1ba44e184b80` — an 18 CKB refund invoice (15 CKB amount + 3 CKB bond penalty) paid from the creator node back to the payer node; creator bond 120 → 117.
- **Hosted Live page:** the production `/#/live` page ran the full cycle through this gateway — real invoice `0x45828476…3a7940fd` paid `Success` and released on reply, plus a second charge paid and refunded over Fiber (`0xea804e49…92564c89`, refund `0x4f64ade3…ce0c97e0`).
- **Evidence:** [`docs/fiber-testnet-evidence.json`](docs/fiber-testnet-evidence.json) · [`docs/fiber-refund-test-evidence.json`](docs/fiber-refund-test-evidence.json) · **write-up:** [`docs/FIBER_TESTNET_TEST.md`](docs/FIBER_TESTNET_TEST.md)

Production notes: verify webhook signatures (or rely on `get_invoice` polling); keep the API key, Fiber node credentials and webhook secrets server-side; replace the in-memory `Map` store with a database; move bond custody to a contract or a custody provider; wire the refund path to a reverse Fiber payment.

## Testing

| Command | Coverage |
| --- | --- |
| `npm test` | **37 unit tests** (19 escrow + 13 gateway state machine + 5 Fiber rail) with Vitest |
| `npm run build` | TypeScript type-check (`tsc --noEmit`) + production Vite build |
| `npm run e2e` | **24 browser checks** — home, live Fiber page, gateway preview flow (pay → reply release, ghost refund), API page, testnet proof page, plugin download, mock DM page, legacy console label |
| `npm run extension:test` | **10 extension checks** — loads the unpacked plugin in Chromium and drives stranger → locked → paywall sent → paid → reply → released |
| Fiber testnet run | **Live integration** — two `fnn v0.10.1` testnet nodes, real 15 CKB `Fibt` payment detected by the gateway (`docs/FIBER_TESTNET_TEST.md`) |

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
| `public/held-extension.zip` | Downloadable plugin bundle (Manifest V3) linked from the product site. |
| `demo-site/` | Separately hosted walkthrough page, video and poster (https://held-walkthrough.vercel.app). Not part of the product site. |
| `src/lib/gateway.ts` | Pure gateway state machine shared by the hosted flow and the API (`gateway.test.ts`). |
| `src/lib/escrow.ts` | Legacy escrow engine retained for the `#/console` demo (`escrow.test.ts`). |
| `src/pages/` | `Home`, `Flow`, `ApiDocs`, `Proof`, `Pay`, and the legacy console pages (`Landing`, `Creator`, `Inbox`, `Receipt`). |
| `scripts/` | `e2e.mjs` (20 checks) and `extension-test.mjs` (10 checks). |
| `docs/` | Product screenshots and the real Fiber testnet evidence (`FIBER_TESTNET_TEST.md`, `fiber-testnet-evidence.json`). |
| `tests/fiber.test.ts` | Unit tests locking the FNN v0.10 JSON-RPC request/response shape for `FiberRpcRail`. |
| `SUBMISSION.md` | Concise project brief for the Fiber Network "Show Me the Use Case" Product Hackathon. |

## Real vs. simulated

| | |
| --- | --- |
| **Real, working code** | Manifest V3 plugin for X and Instagram DMs (exercised end-to-end on the mock X DM page) · gateway API and shared state machine · HTTP endpoints for inbound, pay, reply, decline, refund, Fiber webhook · `FiberRpcRail` (`new_invoice`, `get_invoice`, `settle_invoice`, `send_payment`, `get_payment`) verified on CKB testnet with two real FNN v0.10.1 nodes, a real 15 CKB payment, and a real 18 CKB reverse Fiber refund including the 3 CKB bond penalty · hosted `/#/live` page demonstrated against the testnet gateway · persistent store, per-creator keys, signed webhooks, idempotency, rate limits and deadline scheduler · 71 automated checks |
| **Demo vs. live** | The `/#/live` page settles real testnet `Fibt` through the gateway; the `/#/flow` preview runs the same state machine in the browser using `MockFiberRail`. The testnet payer is a faucet-funded demo node with a daily cap. X/Instagram adapters are validated in Chromium against the mock X DM page; live platform DOM validation is part of the creator beta. |
| **No real money** | No real money moves: the live page and test runs use testnet `Fibt` only. |

## FAQ

**Does the stranger need Held?**
No. The sender needs no extension, account, or payment code. They see a paywall message in the DM thread with a payment link and pay on a public checkout page.

**Does the creator need to install anything?**
Yes. Held is opt-in for the creator: install the browser extension, run the gateway (locally or hosted), and set the price, reply window, bond and allowlist. Without both, DMs arrive normally with no paywall.

**Does Held connect to X or Instagram through their APIs?**
No. It is a Manifest V3 browser extension using content-script DOM adapters on the creator's logged-in web session. No OAuth, API keys, or platform passwords are used. This also means the plugin currently works on the web DM pages, not the mobile apps, and the adapters need updates when platform markup changes.

**Why a paywall message instead of a popup on the stranger's screen?**
Held cannot inject UI into X or Instagram for users who do not have the extension. The paywall is sent into the existing thread from the creator's account as a message with the price, terms, and a link; the creator side sees an inline paywall card. Clicking the link opens Held's checkout page with the full terms.

**What exactly does the checkout page show?**
The price, the reply window, the bond penalty if the creator does not reply, and the payment action. No account or code is required. The `/#/live` page settles a real testnet `Fibt` invoice through the gateway; the `/#/flow` preview simulates the payment with `MockFiberRail`.

**What if the stranger pays and the creator never replies?**
The repayment window expires and the charge moves to `refunded`: the stranger receives the full amount plus the creator's bond penalty, and the creator's bond and promise score update. On the real Fiber rail the gateway sends a reverse Fiber payment from the creator node to the payer's refund invoice, including the bond penalty — verified on CKB testnet.

**What happens if the creator declines?**
The charge moves to `declined`; the payment is refunded with no penalty.

**Are allowlisted contacts or repeat customers charged?**
No. Allowlisted contacts and returning customers are delivered immediately. Standard-tier messages can be paid without a guarantee if the creator enables that price.

**How are funds held and released on Fiber?**
The gateway creates an invoice (`new_invoice`) on the creator's Fiber node, polls `get_invoice` until `Paid`, then marks the charge `held` and delivers the message. The creator's reply calls the release endpoint (`held → answered`). The real rail was verified end-to-end on CKB testnet — see [`docs/FIBER_TESTNET_TEST.md`](docs/FIBER_TESTNET_TEST.md).

**Can other DM platforms or tools use Held?**
Yes. The gateway API is independent of the extension; any backend can call `/v1/inbound` and the charge endpoints. The hosted flow uses the same pure state machine (`src/lib/gateway.ts`) as the API.

## Roadmap

- **Weeks 1–4:** creator beta on live X/Instagram accounts, multi-tenant hosted gateway, funded bond custody contract, first 10–20 creators.
- **Months 2–3:** hosted gateway (creators don't run a node), creator onboarding, bond management, public promise scores, adapter maintenance.
- **Months 4–6:** additional DM surfaces, dispute and bond marketplace, revenue sharing on settled guarantees.

## License

MIT — see [LICENSE](LICENSE). Built for the Fiber Network "Show Me the Use Case" Product Hackathon (2026).
