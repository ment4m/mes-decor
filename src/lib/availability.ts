// Works out which rental items are already taken on a date, from the text of each reserved booking.

export interface StockItem { key: string; name: string; maxQty: number }
export interface Booked { date: string; service: string }
export interface Wanted { name: string; qty: number }

// Items that are the same physical stock
const SHARED_STOCK: Record<string, string> = { 'semicircle-backdrop-frame': 'semicircle-backdrop-drape' }
const stockKey = (item: StockItem): string => SHARED_STOCK[item.key] ?? item.key

const squash = (text: string): string => text.toLowerCase().replace(/\s+/g, '')

// Reads a booking's text into quantities per item. Returns null if any of it isn't a known item.
function readBooking(service: string, catalog: StockItem[]): Map<string, number> | null {
  let rest = squash(service).replace(/^balance–/, '').replace(/\(withsetup\)/g, '')
  const used = new Map<string, number>()
  // Longest names first, so "Beige Velvet Loveseat" is not read as "Velvet Loveseat"
  for (const item of [...catalog].sort((a, b) => b.name.length - a.name.length)) {
    const name = squash(item.name)
    for (let at = rest.indexOf(name); at !== -1; at = rest.indexOf(name)) {
      const after = rest.slice(at + name.length)
      const qty = after.match(/^×(\d+)/)
      // No quantity written down: assume the booking took all of them
      used.set(stockKey(item), (used.get(stockKey(item)) ?? 0) + (qty ? Number(qty[1]) : item.maxQty))
      rest = `${rest.slice(0, at)}|${after.slice(qty?.[0].length ?? 0)}`
    }
  }
  return rest.replace(/[|,]/g, '') ? null : used
}

// Turns "Chiavari Chairs × 20 (with setup)" into a name and quantity
export function parseRequest(label: string, catalog: StockItem[]): Wanted {
  const clean = label.replace(/\s*\(with setup\)/i, '')
  const match = clean.match(/^(.*?)\s*×\s*(\d+)$/)
  const name = match ? match[1] : clean
  const item = catalog.find((i) => squash(i.name) === squash(name))
  return { name: item?.name ?? name, qty: match ? Number(match[2]) : 1 }
}

export function unavailableItems(wanted: Wanted[], services: string[], catalog: StockItem[]): string[] {
  if (!services.length) return []
  const bookings = services.map((s) => readBooking(s, catalog))
  // A booking we can't read (typed by hand, or a package) still closes the whole date
  if (bookings.some((b) => b === null)) return wanted.map((w) => w.name)

  const asked = new Map<string, number>()
  return wanted.filter((w) => {
    const item = catalog.find((i) => i.name === w.name)
    if (!item) return true
    const key = stockKey(item)
    asked.set(key, (asked.get(key) ?? 0) + w.qty)
    const used = bookings.reduce((sum, b) => sum + (b?.get(key) ?? 0), 0)
    return used + (asked.get(key) as number) > item.maxQty
  }).map((w) => w.name)
}
