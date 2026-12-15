/* Platform adapters. Keep every selector in this file. The mock adapter is the
 * deterministic demo; X and Instagram are best-effort and may need selector
 * updates when those sites change their DOM. */
window.HeldAdapters = (() => {
  function text(node) {
    return (node.getAttribute('data-held-text') || node.innerText || '').trim()
  }

  function align(node) {
    const rect = node.getBoundingClientRect()
    return rect.left + rect.width / 2 > window.innerWidth / 2 ? 'out' : 'in'
  }

  function fillComposer(composer, value) {
    if (!composer) return false
    if (composer instanceof HTMLTextAreaElement || composer instanceof HTMLInputElement) {
      const setter = Object.getOwnPropertyDescriptor(
        composer instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
        'value',
      )?.set
      setter?.call(composer, value)
      composer.dispatchEvent(new Event('input', { bubbles: true }))
      composer.focus()
      return true
    }
    composer.focus()
    composer.textContent = value
    composer.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }))
    return true
  }

  return {
    mock: {
      name: 'mock',
      root: () => document.querySelector('[data-held-thread]') ?? document.body,
      threadId: () => {
        const thread = document.querySelector('[data-held-thread]')
        return thread?.getAttribute('data-held-thread') || 'mock_thread'
      },
      messages: () => [...document.querySelectorAll('[data-held-message]')],
      isInbound: (node) => node.getAttribute('data-held-direction') === 'in',
      text,
      sender: (node) => ({
        id: node.getAttribute('data-held-sender') || 'mock_sender',
        handle: node.getAttribute('data-held-handle') || 'stranger',
      }),
      lock: (node) => node.classList.add('held-locked'),
      unlock: (node) => node.classList.remove('held-locked'),
      sendText: (value) => {
        const composer = document.querySelector('[data-held-composer]')
        const send = document.querySelector('[data-held-send]')
        if (!fillComposer(composer, value)) return false
        send?.click()
        return true
      },
      paymentReady: () => true,
    },

    x: {
      name: 'x',
      root: () => document.querySelector('main') ?? document.body,
      threadId: () => location.pathname,
      messages: () => [...document.querySelectorAll('[data-testid="messageEntry"]')],
      isInbound: (node) => align(node) === 'in',
      text: (node) => (node.querySelector('[data-testid="messageText"]')?.innerText || node.innerText || '').trim(),
      sender: () => ({ id: 'x_sender', handle: (location.pathname.split('/').pop() || 'stranger').slice(0, 40) }),
      lock: (node) => node.classList.add('held-locked'),
      unlock: (node) => node.classList.remove('held-locked'),
      sendText: (value) => {
        const composer = document.querySelector('[data-testid="dmComposerTextInput"]')
        const send = document.querySelector('[data-testid="dmComposerSendButton"]')
        if (!fillComposer(composer, value)) return false
        send?.click()
        return true
      },
      paymentReady: () => true,
    },

    instagram: {
      name: 'instagram',
      root: () => document.querySelector('main') ?? document.body,
      threadId: () => location.pathname,
      messages: () => [...document.querySelectorAll('[role="listitem"]')],
      isInbound: (node) => align(node) === 'in',
      text: (node) => (node.innerText || '').trim(),
      sender: () => ({ id: 'ig_sender', handle: (location.pathname.split('/').pop() || 'stranger').slice(0, 40) }),
      lock: (node) => node.classList.add('held-locked'),
      unlock: (node) => node.classList.remove('held-locked'),
      sendText: (value) => {
        const composer = document.querySelector('div[role="textbox"]')
        const send = [...document.querySelectorAll('button')].find((button) => /send/i.test(button.getAttribute('aria-label') || ''))
        if (!fillComposer(composer, value)) return false
        send?.click()
        return true
      },
      paymentReady: () => true,
    },
  }
})()
