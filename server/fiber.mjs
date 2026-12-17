/**
 * Fiber payment rail. The mock rail is used by the local demo and the hosted
 * simulator. The RPC rail talks to a Fiber node (FNN) JSON-RPC endpoint using
 * the real `new_invoice` / `get_invoice` / `settle_invoice` methods.
 *
 * Set FIBER_RPC_URL to an FNN node JSON-RPC endpoint (e.g. http://127.0.0.1:8227)
 * and FIBER_CURRENCY=Fibt on testnet. Formatted values follow FNN v0.10.x:
 * amounts are hex shannons, expiry is a hex string, and the payment hash is
 * read from result.invoice.data.payment_hash.
 */

const SHANNONS_PER_UNIT = 100_000_000n

function randomId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function toShannonsHex(amount, shannonsPerUnit) {
  const shannons = BigInt(Math.round(amount * shannonsPerUnit))
  if (shannons <= 0n) throw new Error('Invoice amount must be positive')
  return `0x${shannons.toString(16)}`
}

function toHexQuantity(value) {
  return `0x${BigInt(Math.floor(value)).toString(16)}`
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
  constructor(url, currency = 'Fibt', shannonsPerUnit = Number(process.env.FIBER_SHANNONS_PER_UNIT ?? 100_000_000)) {
    this.url = url
    this.currency = currency
    this.shannonsPerUnit = shannonsPerUnit
    if (!Number.isFinite(this.shannonsPerUnit) || this.shannonsPerUnit <= 0) {
      throw new Error('FIBER_SHANNONS_PER_UNIT must be a positive number')
    }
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
      amount: toShannonsHex(amount, this.shannonsPerUnit),
      currency: this.currency,
      description,
      expiry: toHexQuantity(expirySeconds),
    })
    const paymentHash =
      result?.invoice?.data?.payment_hash ?? result?.invoice?.payment_hash ?? result?.payment_hash
    const invoiceAddress = result?.invoice_address ?? result?.invoice?.invoice_address
    if (!paymentHash || !invoiceAddress) {
      throw new Error('Fiber new_invoice response is missing payment_hash or invoice_address')
    }
    return {
      invoiceId: paymentHash,
      invoiceAddress,
      paymentHash,
      amount,
      shannons: Math.round(amount * this.shannonsPerUnit),
      currency: this.currency,
      description,
      status: 'Open',
      raw: result,
    }
  }

  /** Returns { status, invoice_address, invoice } from FNN `get_invoice`. */
  async getInvoice(invoiceId) {
    return this.rpc('get_invoice', { payment_hash: invoiceId })
  }

  async settleInvoice(invoiceId, preimage) {
    return this.rpc('settle_invoice', { payment_hash: invoiceId, payment_preimage: preimage })
  }

  /** Pays a Fiber invoice from this node (`send_payment`). Returns the created payment record. */
  async payInvoice(invoiceAddress) {
    return this.rpc('send_payment', { invoice: invoiceAddress })
  }

  /** Reads outbound payment status (`get_payment`) by payment hash. */
  async getPayment(paymentHash) {
    return this.rpc('get_payment', { payment_hash: paymentHash })
  }
}

export { SHANNONS_PER_UNIT }
