# Real Fiber testnet integration test

**Date:** 2026-12-17 · **Fiber node (FNN):** v0.10.1 · **Network:** CKB testnet · **Currency:** `Fibt`

This test runs the Held gateway against two real Fiber testnet nodes — not `MockFiberRail`. Raw results are saved in [`fiber-testnet-evidence.json`](fiber-testnet-evidence.json).

## Topology

| Role | Node | RPC | P2P |
| --- | --- | --- | --- |
| Payer (stranger side) | Node 1 | `http://127.0.0.1:8227` | `127.0.0.1:8228` |
| Creator / invoice issuer | Node 2 | `http://127.0.0.1:8237` | `127.0.0.1:8238` |

- Both nodes run the official `fnn v0.10.1-x86_64-linux-portable` binary with `config/testnet/config.yml`, separate CKB keys funded from `https://faucet.nervos.org`, connected to each other and to the testnet bootnodes.
- Payment channel: `0x430f748e477bc5ce3f00d634ada15201007d37ebfdfd8ef942253543e6eef12f` (`ChannelReady`), opened from Node 1 with 500 CKB funding.
- Held gateway started on port `8788` with:

```sh
PORT=8788 \
FIBER_RPC_URL=http://127.0.0.1:8237 \
FIBER_CURRENCY=Fibt \
FIBER_SHANNONS_PER_UNIT=100000000 \
FIBER_POLL_MS=1000 \
npx tsx server/index.mjs
```

`/health` returned `{"ok":true,"rail":"FiberRpcRail",...}`.

## What ran

1. **`POST /v1/inbound`** created a paywalled Held charge (`chg_mxrauslx019z5`, $15 + $3 bond penalty) and called FNN `new_invoice` on Node 2.
   - Payment hash: `0x11e088e94d55de98383c2f38dd892766ce5af433bf3097a1de5d6f5683c00e5a`
   - Invoice address: `fibt15000000001peucv7vf6h6gfw0pmm6vk35u28g2sl9vn7ju67qnszma9hfmx0zfp43aayyhfzl3tvltgq5jmpgm49jpuw7f0tmfhp7rs87qajvk67zkzezcuhhpqttfp072xawhv7nszpyydmpmpn0wtvf6sg0yx7pzyr994hpjj24xxsfft7gyj9tsulqasem3vxeqdzac24qcgdzjqwhv3w3nxuum56xfz9v4aavck4hgukfc274vaghsfaw97qntt2fx220yp4q95xzvylsu5c3gf463f0ne7ug34dxtxdwutk2qf2zxes55tewrm8l8drw85s5587qh7jfnzhk8600y97eawq3flwmj7yptmg2rr07cadq6hkrggsqavr73w`
   - Amount: `0x59682f00` = 15,000,000,000 shannons = 15 CKB (`Fibt`) at the demo rate of 1 CKB per price unit.
   - Node 2 `get_invoice` reported `Open`.
2. **Fake checkout blocked:** `POST /v1/pay/chg_mxrauslx019z5/pay` returned **409 `demo_checkout_disabled`** — on the real rail the gateway refuses to mark a charge paid manually.
3. **Real Fiber payment:** Node 1 called `send_payment` with the invoice address. `get_payment` reached **`Success`** with fee `0x0`; Node 2 `get_invoice` changed to **`Paid`**.
4. **Automatic settlement detection:** the Held gateway's invoice watcher polled `get_invoice`, saw `Paid`, and moved the charge to **`held`** with `delivered: true` (`paidAt: 1797496247394`, 24-hour reply deadline set).
5. **Reply releases:** `POST /v1/charges/chg_mxrauslx019z5/reply` returned **`answered`**.
6. **On-chain channel effect:** Node 1 local balance went from `39,000,000,000` to `37,500,000,000` shannons; Node 2 local balance went from `1,000,000,000` to `2,500,000,000` shannons — exactly **15 CKB** moved over the channel.

## What this proves and what it does not

- **Proven:** `FiberRpcRail` creates real Fiber testnet invoices (`new_invoice`), reads real invoice status (`get_invoice`), detects real settlement automatically, and drives the Held state machine from `paywalled` → `held` → `answered` on an actual Fiber testnet payment.
- **Not yet on-chain:** refunds on the real rail are still ledger-level transitions in the gateway. A reverse Fiber payment (creator node paying the stranger's invoice) is roadmap work; the test did not move funds back.
- **Hosted demo:** the static hosted demo at `https://held-dm.vercel.app` has no Fiber node attached, so it still uses `MockFiberRail` and discloses that in the UI. Setting `FIBER_RPC_URL` on the reference server switches to the verified real rail.

## How to reproduce

1. Install FNN v0.10.1 (`fnn`, `fnn-cli`, `config/testnet/config.yml`) into two node directories with separate CKB testnet keys.
2. Fund both CKB addresses from `https://faucet.nervos.org`.
3. Connect Node 1 to Node 2's peer address, then open a channel:

```sh
curl -s -X POST -H 'Content-Type: application/json' \
  -d '{"id":1,"jsonrpc":"2.0","method":"open_channel","params":[{"pubkey":"<node2_pubkey>","funding_amount":"0xba43b7400","public":true}]}' \
  http://127.0.0.1:8227
```

4. Wait for `state_name: "ChannelReady"` via `list_channels` on both nodes.
5. Start the Held gateway with `FIBER_RPC_URL=http://127.0.0.1:8237` as above.
6. `POST /v1/inbound` → read `charge.invoiceAddress` → pay it from Node 1 with `send_payment` → watch the charge become `held` → reply.

## Reverse Fiber refund + bond penalty test (2026-12-17)

A second testnet run verified the complete ghost-refund path with real Fiber payments.

1. `POST /v1/inbound` created charge `chg_mxrdmq9muci9w` with invoice `0xd9eef3cc0cfd53ddfcb45a02a2546507c0f26b807437f9bbeb935b51f00f1d9b` (15 CKB).
2. The hosted-style payer flow (`POST /v1/pay/chg_mxrdmq9muci9w/pay`) paid the invoice from the payer node: `get_payment` reached `Success`, receiver `get_invoice` reported `Paid`, and the gateway moved the charge to `held` with `delivered: true`.
3. `POST /v1/charges/chg_mxrdmq9muci9w/refund` with `simulateDeadline: true` created an 18 CKB refund invoice on the payer node (15 CKB amount + 3 CKB bond penalty) and the creator node paid it with `send_payment`:
   - Refund payment hash: `0xe5cfd3f50dbc5ca4836246d464994ec676c4fd2c21fa9991e84a1ba44e184b80`
   - Payer node invoice status: `Paid` · creator payment `get_payment`: `Success`
4. Channel movement: payer local balance 384 CKB → 387 CKB (+3 CKB net), creator local balance 16 CKB → 13 CKB (−3 CKB net) — the 15 CKB payment returned and the 3 CKB bond penalty moved from the creator node to the payer.
5. Creator state after refund: bond `120 → 117`, `broken: 1 → 2`.

Raw results: [`fiber-refund-test-evidence.json`](fiber-refund-test-evidence.json).

## Hosted live page verification (2026-12-17)

The hosted `/#/live` page was run against the public gateway connected to the same Fiber testnet nodes. Clicking **Send a test DM** created a real invoice, **Pay on Fiber testnet** settled it from the testnet demo payer node (payment hash `0x45828476917450891fbb53009b757cfa01e54c86467685572f4d97f13a7940fd`, status `Success`), and **Send reply** moved the charge to `answered`. A separate hosted run verified the **Simulate missed reply → refund** path: paid invoice `0xea804e49f825f946cfa21c339cefc55302bf1e8b928da47297f2a1ed92564c89` and reverse refund payment `0x4f64ade3edf034ff01b5274cca5e3752a15b82f2400af8deb09ca763ce0c97e0` both reached `Success`.

Operational controls on the gateway: persistent JSON store (`HELD_DATA_PATH`), per-creator API keys (`HELD_CREATOR_KEYS`), multiple global keys (`HELD_API_KEYS`), HMAC-SHA256 webhook signatures (`FIBER_WEBHOOK_SECRET`), `Idempotency-Key` support on inbound, per-IP rate limiting (`HELD_RATE_LIMIT_PER_MIN`), automatic deadline refunds (`HELD_SCHEDULER_MS`), and a daily cap on the testnet demo payer (`FIBER_DEMO_DAILY_LIMIT_UNITS`).
