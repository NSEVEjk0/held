/* Held content script: observes the DM surface, locks unknown inbound messages,
 * inserts the paywall, polls the charge, and releases on the creator's reply. */
(() => {
  const host = location.hostname
  const adapter = host.includes('instagram')
    ? window.HeldAdapters.instagram
    : host.includes('x.com') || host.includes('twitter.com')
      ? window.HeldAdapters.x
      : window.HeldAdapters.mock
  if (!adapter) return

  const seen = new WeakSet()
  const active = new Map()
  const panel = makePanel()
  let settings = null

  chrome.runtime.sendMessage({ type: 'settings' }, (response) => {
    settings = response?.settings ?? null
    panel.update()
  })

  const observer = new MutationObserver(() => scan())
  observer.observe(document.body, { childList: true, subtree: true })
  window.addEventListener('popstate', () => setTimeout(scan, 250))

  let primed = false
  scan()
  window.setInterval(scan, 1200)
  window.setInterval(poll, 2500)

  function scan() {
    const nodes = adapter.messages()
    if (!primed) {
      primed = true
      if (adapter.name !== 'mock') {
        nodes.forEach((node) => seen.add(node))
        return
      }
    }
    for (const node of nodes) {
      if (seen.has(node)) continue
      seen.add(node)
      if (!adapter.isInbound(node)) {
        handleOutbound(node)
        continue
      }
      handleInbound(node)
    }
  }

  function handleInbound(node) {
    const message = adapter.text(node)
    if (!message || message.length < 1) return
    if (looksLikeHeldCopy(message)) return
    const sender = adapter.sender(node)
    chrome.runtime.sendMessage(
      {
        type: 'create',
        payload: {
          platform: adapter.name,
          threadId: adapter.threadId(),
          senderId: sender.id,
          senderHandle: sender.handle,
          message,
        },
      },
      (response) => {
        if (!response || response.error) return
        if (response.action === 'delivered' || !response.charge) {
          node.classList.add('held-delivered')
          return
        }
        installCard(node, response.charge, response.reply)
      },
    )
  }

  function installCard(node, charge, reply) {
    if (!charge?.id || document.querySelector(`[data-held-charge="${charge.id}"]`)) return
    adapter.lock(node)
    const card = document.createElement('div')
    card.className = 'held-inline'
    card.setAttribute('data-held-charge', charge.id)
    card.innerHTML = `
      <div class="held-inline-head">
        <span class="held-badge">Held paywall</span>
        <span class="held-amount">$${charge.amount}</span>
      </div>
      <p class="held-inline-copy">${escapeHtml(reply || 'Pay to deliver this message.')}</p>
      <div class="held-inline-actions">
        <button class="held-send" type="button">Send paywall</button>
        ${charge.paymentUrl ? `<a class="held-link" href="${escapeAttr(charge.paymentUrl)}" target="_blank" rel="noreferrer">Payment page</a>` : ''}
        <button class="held-pay" type="button">Demo pay</button>
      </div>
      <p class="held-status">Waiting for payment · the message is not in the inbox yet.</p>
    `
    node.insertAdjacentElement('afterend', card)
    const entry = { id: charge.id, charge, node, card, threadId: adapter.threadId(), status: 'paywalled' }
    active.set(charge.id, entry)

    card.querySelector('.held-send')?.addEventListener('click', () => {
      const text = `${reply || 'This creator charges for a guaranteed reply.'}\n\nPay here: ${charge.paymentUrl || '(payment link)'}`
      const sent = adapter.sendText(text)
      const button = card.querySelector('.held-send')
      if (button) button.textContent = sent ? 'Paywall sent' : 'Copy paywall'
      if (!sent) navigator.clipboard?.writeText(text).catch(() => {})
      card.querySelector('.held-status').textContent = sent
        ? 'Paywall sent. Waiting for payment.'
        : 'Paywall copied — paste it into the thread.'
    })

    card.querySelector('.held-pay')?.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'pay', chargeId: charge.id }, () => poll())
    })
  }

  function handleOutbound(node) {
    const text = adapter.text(node)
    if (!text || looksLikeHeldCopy(text)) return
    const threadId = adapter.threadId()
    const candidates = [...active.values()].filter(
      (entry) => entry.threadId === threadId && (entry.status === 'held' || entry.status === 'paywalled'),
    )
    const entry = candidates[candidates.length - 1]
    if (!entry) return
    chrome.runtime.sendMessage(
      { type: 'reply', chargeId: entry.id, text },
      (response) => {
        if (response?.charge) apply(entry, response.charge)
      },
    )
  }

  function poll() {
    for (const entry of active.values()) {
      if (entry.status === 'answered' || entry.status === 'refunded' || entry.status === 'declined') continue
      chrome.runtime.sendMessage({ type: 'get', chargeId: entry.id }, (response) => {
        if (response?.charge) apply(entry, response.charge)
      })
    }
  }

  function apply(entry, charge) {
    entry.charge = charge
    entry.status = charge.status
    const status = entry.card.querySelector('.held-status')
    if (!status) return
    if (charge.status === 'held') {
      adapter.unlock(entry.node)
      entry.card.classList.add('is-paid')
      const pay = entry.card.querySelector('.held-pay')
      const send = entry.card.querySelector('.held-send')
      if (pay) pay.remove()
      if (send) send.remove()
      status.textContent = `Paid. $${charge.amount} is held until the creator replies.`
    } else if (charge.status === 'answered') {
      adapter.unlock(entry.node)
      entry.card.classList.add('is-answered')
      status.textContent = `Answered. $${charge.amount} released.`
      panel.update()
    } else if (charge.status === 'refunded') {
      entry.card.classList.add('is-refunded')
      status.textContent = `Window closed. $${charge.amount + charge.penalty} refunded.`
    } else if (charge.status === 'paywalled') {
      status.textContent = 'Waiting for payment · the message is not in the inbox yet.'
    }
  }

  function makePanel() {
    const node = document.createElement('div')
    node.className = 'held-panel'
    node.innerHTML = `
      <span class="held-panel-dot"></span>
      <span class="held-panel-title">Held</span>
      <span class="held-panel-copy">Connecting…</span>
    `
    document.body.appendChild(node)
    return {
      update() {
        const copy = node.querySelector('.held-panel-copy')
        if (!copy) return
        copy.textContent = settings
          ? `Active on ${adapter.name} · $${settings.price} · ${settings.windowHours}h`
          : 'Set your API key in the extension popup'
      },
    }
  }

  function looksLikeHeldCopy(text) {
    return /^held\b/i.test(text) || /charges \$?\d+/i.test(text) || /pay here/i.test(text)
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, '&#96;')
  }
})()
