export function money(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`
}

export function pct(value: number | null): string {
  if (value === null) return '—'
  return `${Math.round(value * 100)}%`
}

export function shortAddress(address: string): string {
  if (address.length <= 14) return address
  return `${address.slice(0, 8)}…${address.slice(-6)}`
}

export function countdown(deadline: number, now: number): string {
  const left = deadline - now
  if (left <= 0) return 'window closed'
  const totalMinutes = Math.ceil(left / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const rest = hours % 24
    return `${days}d ${rest}h left`
  }
  if (hours > 0) return `${hours}h ${minutes}m left`
  return `${minutes}m left`
}

export function relative(timestamp: number, now: number): string {
  const diff = now - timestamp
  if (diff < 60_000) return 'just now'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function fullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function fakeHash(seed: string): string {
  let a = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    a ^= seed.charCodeAt(i)
    a = Math.imul(a, 0x01000193)
  }
  let b = 0x9e3779b9
  for (let i = seed.length - 1; i >= 0; i--) {
    b ^= seed.charCodeAt(i)
    b = Math.imul(b, 0x85ebca6b)
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0')
  return `0x${hex(a)}${hex(b)}${hex(a ^ b)}${hex((a + b) | 0)}`
}
