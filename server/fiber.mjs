/**
 * Fiber payment rail. The mock rail is used by the local demo and the hosted
 * simulator. The RPC rail talks to a Fiber node's JSON-RPC endpoint
 * (default http://127.0.0.1:8227) using the real `new_invoice` / `settle_invoice`
 * methods; set FIBER_RPC_URL and FIBER_CURRENCY=Fibt to use it.
 */

const SHANNONS_PER_UNIT = 100_000_000n

function randomId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function hexAmount(amount) {
  return `0x${BigInt(Math.round(amount * 100)).toString(16)}`
}

export class MockFiberRail {
  constructor(publicUrl) {
    this.publicUrl = publicUrl.replace(/\/$/, '')
    this.invoices = new Map()
  }

  async createInvoice({ amount, description, expirySeconds = 3600 }) {
    const invoiceId = randomId('inv')
    const invoice = {
      invoiceId,
      invoiceAddress: `fibt1q${invoiceId.replace(/[^a-z0-9]/g, '').slice(0, 32)}`,
      paymentHash: `0x${invoiceId.replace(/[^a-f0-9]/g, '').padEnd(64, '0').slice(0, 64)}`,
      amount,
      currency: 'Fibt',
      description,
      status: 'Open',
      expiresAt: Date.now() + expirySeconds * 1000,
      paymentUrl: `${this.publicUrl}/#/pay/${invoiceId}`,
    }
    this.invoices.set(invoiceId, invoice)
    return invoice
  }

  async getInvoice(invoiceId) {
    return this.invoices.get(invoiceId) ?? null
  }

  async settleInvoice(invoiceId) {
    const invoice = this.invoices.get(invoiceId)
    if (!invoice) return null
    const paid = { ...invoice, status: 'Paid', settledAt: Date.now() }
    this.invoices.set(invoiceId, paid)
    return paid
  }
}

export class FiberRpcRail {
  constructor(url, currency = 'Fibt') {
    this.url = url
    this.currency = currency
    this.nextId = 1
  }

  async rpc(method, params) {
    const response = await fetch(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: this.nextId++, method, params: [params] }),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok || body.error) {
      throw new Error(`Fiber ${method} failed: ${JSON.stringify(body.error ?? body)}`)
    }
    return body.result
  }

  async createInvoice({ amount, description, expirySeconds = 3600 }) {
    const result = await this.rpc('new_invoice', {
      amount: hexAmount(amount),
      currency: this.currency,
      description,
      expiry: expirySeconds,
    })
    const invoiceId = result.payment_hash ?? result.invoice?.payment_hash ?? randomId('inv')
    return {
      invoiceId,
      invoiceAddress: result.invoice_address,
      paymentHash: invoiceId,
      amount,
      currency: this.currency,
      description,
      status: 'Open',
      raw: result,
    }
  }

  async getInvoice(invoiceId) {
    return this.rpc('get_invoice', { payment_hash: invoiceId })
  }

  async settleInvoice(invoiceId, preimage) {
    return this.rpc('settle_invoice', { payment_hash: invoiceId, payment_preimage: preimage })
  }
}

export { SHANNONS_PER_UNIT }
