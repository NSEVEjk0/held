import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { FiberRpcRail, MockFiberRail } from '../server/fiber.mjs'

const originalFetch = globalThis.fetch

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('FiberRpcRail (FNN v0.10.x JSON-RPC)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('creates an FNN-compatible invoice: hex shannons, hex-string expiry, nested payment hash', async () => {
    const calls: { url: string; body: any }[] = []
    globalThis.fetch = vi.fn(async (url: any, init: any) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) })
      return jsonResponse({
        jsonrpc: '2.0',
        id: 1,
        result: {
          invoice_address: 'fibt1testinvoice',
          invoice: {
            currency: 'Fibt',
            amount: '0x59682f00',
            data: { payment_hash: '0x' + 'ab'.repeat(32) },
          },
        },
      })
    }) as unknown as typeof fetch

    const rail = new FiberRpcRail('http://127.0.0.1:8237', 'Fibt', 100_000_000)
    const invoice = await rail.createInvoice({ amount: 15, description: 'Held: Maya reply', expirySeconds: 3600 })

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('http://127.0.0.1:8237')
    expect(calls[0].body.method).toBe('new_invoice')
    expect(calls[0].body.params[0]).toEqual({
      amount: '0x59682f00',
      currency: 'Fibt',
      description: 'Held: Maya reply',
      expiry: '0xe10',
    })
    expect(invoice.invoiceId).toBe('0x' + 'ab'.repeat(32))
    expect(invoice.invoiceAddress).toBe('fibt1testinvoice')
    expect(invoice.shannons).toBe(1_500_000_000)
  })

  it('supports a custom shannons-per-unit rate and rejects invalid rates', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({
        jsonrpc: '2.0',
        id: 1,
        result: { invoice_address: 'fibt1x', invoice: { data: { payment_hash: '0x1234' } } },
      }),
    ) as unknown as typeof fetch
    const rail = new FiberRpcRail('http://127.0.0.1:8237', 'Fibt', 1_000_000_000)
    const invoice = await rail.createInvoice({ amount: 2, description: 'two' })
    expect(invoice.shannons).toBe(2_000_000_000)
    const sent = JSON.parse((globalThis.fetch as any).mock.calls[0][1].body)
    expect(sent.params[0].amount).toBe('0x77359400') // 2,000,000,000
    expect(() => new FiberRpcRail('http://127.0.0.1:8237', 'Fibt', 0)).toThrow()
  })

  it('reads real status from get_invoice and passes the payment hash', async () => {
    const seen: any[] = []
    globalThis.fetch = vi.fn(async (_url: any, init: any) => {
      seen.push(JSON.parse(init.body))
      return jsonResponse({ jsonrpc: '2.0', id: 2, result: { invoice_address: 'fibt1x', status: 'Paid', invoice: {} } })
    }) as unknown as typeof fetch
    const rail = new FiberRpcRail('http://127.0.0.1:8237')
    const result = await rail.getInvoice('0x' + 'cd'.repeat(32))
    expect(seen[0].method).toBe('get_invoice')
    expect(seen[0].params[0]).toEqual({ payment_hash: '0x' + 'cd'.repeat(32) })
    expect(result.status).toBe('Paid')

    await rail.payInvoice('fibt1invoice')
    expect(seen[1].method).toBe('send_payment')
    expect(seen[1].params[0]).toEqual({ invoice: 'fibt1invoice' })
    await rail.getPayment('0x' + 'ef'.repeat(32))
    expect(seen[2].method).toBe('get_payment')
    expect(seen[2].params[0]).toEqual({ payment_hash: '0x' + 'ef'.repeat(32) })
  })

  it('surfaces FNN JSON-RPC errors and malformed invoice responses', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'Invalid params' } }),
    ) as unknown as typeof fetch
    const rail = new FiberRpcRail('http://127.0.0.1:8237')
    await expect(rail.createInvoice({ amount: 1, description: 'x' })).rejects.toThrow('new_invoice failed')

    globalThis.fetch = vi.fn(async () => jsonResponse({ jsonrpc: '2.0', id: 1, result: {} })) as unknown as typeof fetch
    await expect(rail.createInvoice({ amount: 1, description: 'x' })).rejects.toThrow('missing payment_hash')
  })

  it('MockFiberRail still creates, reads and settles demo invoices', async () => {
    const rail = new MockFiberRail('http://localhost:5173')
    const invoice = await rail.createInvoice({ amount: 15, description: 'demo' })
    expect(invoice.invoiceId).toMatch(/^inv_/)
    expect((await rail.getInvoice(invoice.invoiceId)).status).toBe('Open')
    expect((await rail.settleInvoice(invoice.invoiceId)).status).toBe('Paid')
  })
})
