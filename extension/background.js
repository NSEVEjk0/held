const DEFAULTS = {
  apiUrl: 'http://localhost:8787',
  apiKey: 'held_demo_key',
  creatorId: 'creator_maya',
  creatorName: 'Maya Okonkwo',
  price: 15,
  windowHours: 24,
  penalty: 3,
  allowlist: '',
}

const localCharges = new Map()

async function getSettings() {
  const stored = await chrome.storage.local.get('held')
  return { ...DEFAULTS, ...(stored.held ?? {}) }
}

async function saveSettings(patch) {
  const current = await getSettings()
  const next = { ...current, ...patch }
  await chrome.storage.local.set({ held: next })
  return next
}

async function api(path, body, method = 'POST') {
  const settings = await getSettings()
  const response = await fetch(`${settings.apiUrl.replace(/\/$/, '')}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${settings.apiKey}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}))
    throw new Error(detail.message ?? detail.error ?? `Held API ${response.status}`)
  }
  return response.json()
}

function localCharge(payload, settings) {
  const now = Date.now()
  const charge = {
    id: `chg_local_${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    creatorId: settings.creatorId,
    platform: payload.platform,
    threadId: payload.threadId,
    senderId: payload.senderId,
    senderHandle: payload.senderHandle,
    message: payload.message,
    status: 'paywalled',
    tier: 'guaranteed',
    amount: settings.price,
    penalty: settings.penalty,
    createdAt: now,
    delivered: false,
    paymentUrl: '',
  }
  localCharges.set(charge.id, charge)
  return {
    action: 'paywall',
    reply: `${settings.creatorName} charges $${settings.price} for a guaranteed reply.`,
    charge,
  }
}

async function createCharge(payload) {
  const settings = await getSettings()
  try {
    const result = await api('/v1/inbound', {
      platform: payload.platform,
      creatorId: settings.creatorId,
      threadId: payload.threadId,
      senderId: payload.senderId,
      senderHandle: payload.senderHandle,
      message: payload.message,
      tier: 'guaranteed',
    })
    if (result.charge) result.charge.local = false
    return result
  } catch (error) {
    const fallback = localCharge(payload, settings)
    fallback.local = true
    fallback.warning = error instanceof Error ? error.message : String(error)
    return fallback
  }
}

async function getCharge(id) {
  if (localCharges.has(id)) return { charge: localCharges.get(id), local: true }
  try {
    const result = await api(`/v1/charges/${encodeURIComponent(id)}`, undefined, 'GET')
    return { ...result, local: false }
  } catch {
    return { charge: { id, status: 'unknown' }, local: true }
  }
}

async function payCharge(id) {
  if (localCharges.has(id)) {
    const charge = localCharges.get(id)
    const settings = await getSettings()
    const paid = {
      ...charge,
      status: 'held',
      paidAt: Date.now(),
      deadline: Date.now() + settings.windowHours * 3_600_000,
      delivered: true,
    }
    localCharges.set(id, paid)
    return { charge: paid, local: true }
  }
  try {
    const result = await api(`/v1/pay/${encodeURIComponent(id)}/pay`, {})
    return { ...result, local: false }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

async function replyCharge(id, text) {
  if (localCharges.has(id)) {
    const charge = localCharges.get(id)
    const answered = { ...charge, status: 'answered', reply: text, repliedAt: Date.now(), settledAt: Date.now() }
    localCharges.set(id, answered)
    return { charge: answered, local: true }
  }
  try {
    const result = await api(`/v1/charges/${encodeURIComponent(id)}/reply`, { text })
    return { ...result, local: false }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handle = async () => {
    switch (message.type) {
      case 'settings':
        return { settings: await getSettings() }
      case 'saveSettings':
        return { settings: await saveSettings(message.patch ?? {}) }
      case 'create':
        return createCharge(message.payload ?? {})
      case 'get':
        return getCharge(message.chargeId)
      case 'pay':
        return payCharge(message.chargeId)
      case 'reply':
        return replyCharge(message.chargeId, message.text ?? '')
      default:
        return { error: 'unknown_message' }
    }
  }
  handle().then(sendResponse).catch((error) => sendResponse({ error: String(error) }))
  return true
})
