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

const ids = ['apiUrl', 'apiKey', 'creatorName', 'price', 'windowHours', 'penalty', 'allowlist']

async function load() {
  const stored = await chrome.storage.local.get('held')
  const settings = { ...DEFAULTS, ...(stored.held ?? {}) }
  for (const id of ids) {
    const input = document.getElementById(id)
    if (input) input.value = settings[id] ?? ''
  }
}

document.getElementById('save')?.addEventListener('click', async () => {
  const patch = {
    apiUrl: document.getElementById('apiUrl').value.trim() || DEFAULTS.apiUrl,
    apiKey: document.getElementById('apiKey').value.trim() || DEFAULTS.apiKey,
    creatorName: document.getElementById('creatorName').value.trim() || DEFAULTS.creatorName,
    price: Number(document.getElementById('price').value) || DEFAULTS.price,
    windowHours: Number(document.getElementById('windowHours').value) || DEFAULTS.windowHours,
    penalty: Number(document.getElementById('penalty').value) || DEFAULTS.penalty,
    allowlist: document.getElementById('allowlist').value.trim(),
  }
  const stored = await chrome.storage.local.get('held')
  await chrome.storage.local.set({ held: { ...DEFAULTS, ...(stored.held ?? {}), ...patch } })
  const status = document.getElementById('status')
  if (status) status.textContent = 'Saved. Reload the DM tab to apply.'
})

void load()
