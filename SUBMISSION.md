# Held — Project Brief

Fiber Network "Show Me the Use Case" Product Hackathon · 2026

## Project

**Name:** Held

**One-liner:** The paywall between a creator's DMs and strangers — payment is held on Fiber until the creator replies, and ghosting refunds the stranger plus a bond penalty.

**Product form:** A browser-extension plugin (Manifest V3 add-on that runs on the creator's existing X or Instagram DM page) plus a gateway API. Held is not a standalone inbox app and not another app to check; the creator keeps the DM interface they already use.

## Links

- **Hosted product interface:** https://held-dm.vercel.app
- **Live on Fiber testnet:** https://held-dm.vercel.app/#/live
- **Flow preview:** https://held-dm.vercel.app/#/flow
- **API reference:** https://held-dm.vercel.app/#/api
- **Fiber testnet proof:** https://held-dm.vercel.app/#/proof
- **Extension demo page:** https://held-dm.vercel.app/dm-demo.html
- **Source repository:** https://github.com/NSEVEjk0/held (MIT)
- **Demo video page:** https://held-walkthrough.vercel.app
- **Demo video (direct MP4):** https://held-walkthrough.vercel.app/held-demo.mp4
- **Demo video (repository):** https://github.com/NSEVEjk0/held/blob/main/demo-site/held-demo.mp4
- **Team:** Held — NSEVEjk0 (solo)

## Project summary

Held is a browser-extension plugin and gateway API for creators on X and Instagram. A stranger's DM is locked in the gateway; the plugin answers with a paywall link (price, reply window, bond penalty). When payment settles on Fiber, the message is delivered into the creator's normal thread and a reply clock starts. When the creator replies in that same thread, the plugin sees the outbound message and releases the held amount. If the creator ghosts past the deadline, the stranger gets the amount back plus a penalty paid from the creator's bond. Allowlisted contacts and returning customers bypass the paywall. The creator keeps the DM app they already use — Held sits in the DM path and makes the reply the settlement.

## User experience

Only the creator installs the plugin (a Manifest V3 browser extension on the existing X or Instagram web DM page) and runs the gateway. The stranger does not need Held, an extension, an account, or a code: they receive a paywall message in the existing thread with the price, reply window, bond terms, and a payment link, then pay on a public checkout page. After settlement the message is delivered into the creator's normal thread; the creator's reply in the same thread releases the payment. If the creator does not reply before the deadline, the stranger is refunded the amount plus the creator's bond penalty. Held does not use official X/Instagram APIs or OAuth; the adapters operate on the logged-in web session and are validated against the mock X DM page in this environment.

## Target audience, market research, PMF and acquisition

- **Audience:** adult creators and paid-DM creators on X and Instagram who already charge for DMs or want to; secondarily, creators who receive cold DMs.
- **Market:** paid DMs are already monetized (DialMe 80%, Paycall 88%, FastPass 75–85%); crypto competitors include DMpay and Cherry. None of them enforce the promise — the creator can take payment and never reply.
- **Product-market fit:** the open space is a trustless reply guarantee with a ghost penalty. Payment processors also decide who may earn, and the creators most willing to charge for DMs are the most exposed. Held lets them monetize with a rule enforced by the payment rail rather than by the platform.
- **Acquisition:** creator communities and paid-DM comparison content, a free browser-extension install, and direct onboarding of a first cohort of paid-DM creators; allowlisted returning customers drive repeat usage.

## Technical breakdown — Fiber Network and CKB

- `server/fiber.mjs` defines two payment rails behind one interface: `MockFiberRail` (browser preview / local testing) and `FiberRpcRail`, which calls a Fiber node's JSON-RPC endpoint at `FIBER_RPC_URL` (default `http://127.0.0.1:8227`) using `new_invoice`, `get_invoice`, `settle_invoice`, `send_payment` and `get_payment`, in `Fibt` on testnet. Amounts are sent as hex shannons. The hosted `/#/live` page runs on `FiberRpcRail` against a testnet node and payer node.
- The gateway (`server/index.mjs`) owns the charge lifecycle: `POST /v1/inbound` returns a paywall without delivering the message; payment settlement flips the charge to `held` and starts the reply clock; `POST /v1/charges/:id/reply` is the release proof; `decline` refunds with no penalty; `refund` returns the amount plus the bond penalty; `POST /v1/webhooks/fiber` receives Fiber invoice events.
- The state machine lives in `src/lib/gateway.ts` (`paywalled → held → answered`, or `held → refunded / declined`) and is shared by the plugin's API, the hosted flow simulator and the tests. The plugin keeps a local fallback when the API is offline.
- **Verification:** 37 unit tests (escrow + gateway + Fiber rail), 24 hosted/API/live/proof/mock-page browser checks, and 10 extension checks that load the unpacked plugin in Chromium and drive the full flow: stranger DM → locked → paywall sent → paid → held → reply → released. The real `FiberRpcRail` was run end-to-end against two `fnn v0.10.1` nodes on CKB testnet: a real 15 CKB `Fibt` invoice (`0x11e088e9…3c00e5a`) was paid, detected as `Paid`, moved to `held` + delivered, and released on reply. A reverse Fiber refund (`0xe5cfd3f5…4e184b80`, 18 CKB = payment + 3 CKB bond penalty) was paid from the creator node to the payer node, moving net 3 CKB of bond penalty (bond 120 → 117). The hosted `/#/live` page ran the full flow on production against the gateway (real payment `0x45828476…3a7940fd`; reverse refund `0x4f64ade3…ce0c97e0`). Gateway hardening includes persisted state (`HELD_DATA_PATH`), per-creator keys, HMAC-signed webhook verification, idempotency keys, rate limiting and an automatic deadline scheduler. Evidence: `docs/FIBER_TESTNET_TEST.md`, `docs/fiber-testnet-evidence.json`, `docs/fiber-refund-test-evidence.json`.

## Real vs. simulated

- **Real and working:** Manifest V3 plugin (X, Instagram and mock adapters), gateway HTTP API, shared state machine, Fiber webhook handling with HMAC signatures, persisted store, per-creator API keys, idempotency, rate limiting and deadline scheduler. `FiberRpcRail` (`new_invoice`, `get_invoice`, `settle_invoice`, `send_payment`, `get_payment`) is verified on CKB testnet with two real FNN v0.10.1 nodes: a 15 CKB `Fibt` payment was detected and released, and an 18 CKB reverse Fiber refund (including the 3 CKB bond penalty) was paid from the creator node back to the payer node. The hosted `/#/live` page ran the full cycle on production against the testnet gateway. 71 automated checks.
- **Testnet vs. production:** the `/#/live` page settles real testnet `Fibt` through the gateway with a faucet-funded testnet payer node capped daily; the `/#/flow` preview runs the same state machine in the browser. No real money moves. X/Instagram adapters are exercised against the mock X DM page; live platform DOM validation and funded mainnet bond custody are the next integration steps.

## Roadmap and go-to-market

- **Phase 1 (weeks 1–4):** live X/Instagram validation, multi-tenant hosted gateway, funded bond custody contract, plugin beta to the first 10–20 creators.
- **Phase 2 (months 2–3):** hosted gateway so creators do not run a node; onboarding, bond management, public promise scores; X/Instagram adapter maintenance.
- **Phase 3 (months 4–6):** additional DM surfaces, dispute and bond marketplace, revenue share on settled guarantees; growth through creator communities and paid-DM creators.

## AI tooling disclosure

AI tooling was used for implementation, tests and documentation. Claiming the $20 AI tooling allowance if applicable.
