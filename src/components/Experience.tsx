import React, { useState, useEffect, useCallback } from 'react'
import RentalAgreement, { AGREEMENT_VERSION } from './RentalAgreement'
import DateTimePicker from './DateTimePicker'
import { fetchItemPrices, fetchReservedDates } from '../lib/airtable'
import { geocodeAddress } from '../lib/geocode'

export type ItemKey = string
export type PaymentType = 'full' | 'deposit'
type DeliveryType = 'pickup' | 'delivery'

export interface ExperienceItem {
  id:        number
  key:       ItemKey
  name:      string
  images:    string[]
  fullPrice: number
  unit:      string
  maxQty:    number
  minQty?:   number
}

export const RENTAL_ITEMS: ExperienceItem[] = [
  { id: 1, key: 'serpentine-table',    name: 'Serpentine Table',        images: ['/rental/rental1.jpg'], fullPrice: 300, unit: 'item',  maxQty: 1  },
  { id: 2, key: 'chiavari-chairs',     name: 'Chiavari Chairs',         images: ['/rental/rental2.jpg'], fullPrice: 5,   unit: 'chair', maxQty: 40, minQty: 10 },
  { id: 3, key: 'grad-marquee',        name: 'Grad Marquee Letters',    images: ['/rental/rental3.jpg'], fullPrice: 150, unit: 'item',  maxQty: 1  },
  { id: 4, key: 'velvet-loveseat',     name: 'Velvet Loveseat',         images: ['/rental/rental4.png'], fullPrice: 75,  unit: 'item',  maxQty: 1  },
  { id: 5, key: 'backdrop-stand',      name: 'Backdrop Stand',          images: ['/rental/rental5.png'], fullPrice: 50,  unit: 'item',  maxQty: 1  },
  { id: 6, key: 'cylinder-pedestals',  name: 'Cylinder Pedestals',      images: ['/rental/rental6.png'], fullPrice: 100, unit: 'item',  maxQty: 1  },
  { id: 7, key: 'gold-geo-stands',     name: 'Gold Geometric Stands',   images: ['/rental/rental7.png'], fullPrice: 60,  unit: 'item',  maxQty: 1  },
  { id: 8, key: 'gold-cocktail-tables',name: 'Gold Cocktail Tables',    images: ['/rental/rental8.png'], fullPrice: 60,  unit: 'item',  maxQty: 1  },
  { id: 9, key: 'white-box-pedestals', name: 'White Box Pedestals',     images: ['/rental/rental9.png'], fullPrice: 60,  unit: 'item',  maxQty: 1  },
  { id: 10, key: 'wave-drape-set',     name: 'Wave-Shaped Stand Set with Ivory Drape Set', images: ['/rental/rental10.jpg'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 11, key: 'pipe-drape-stand',   name: 'Pipe & Drape Backdrop Stand (Adjustable 8ft–20ft)', images: ['/rental/rental11.jpg'], fullPrice: 40, unit: 'item', maxQty: 6 },
  { id: 12, key: '3d-backdrop-panel',  name: '1 Piece 3D Backdrop Panel',  images: ['/rental/rental12.jpg'], fullPrice: 100, unit: 'item', maxQty: 1 },
  { id: 13, key: 'backdrop-wood-panels', name: 'Backdrop Wooden Panels',          images: ['/rental/rental13.jpg'], fullPrice: 70,  unit: 'item', maxQty: 1 },
  { id: 14, key: 'backdrop-ivory-drape',         name: 'Backdrop Stand with Ivory Drapery',           images: ['/rental/rental14.png'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 15, key: 'backdrop-ivory-drape-premium', name: 'Backdrop Stand with Ivory Drapery (Premium)',                        images: ['/rental/rental15.png'], fullPrice: 300, unit: 'item', maxQty: 1 },
  { id: 16, key: 'loveseat-couch-rental',        name: 'Loveseat Couch Rental – Bridal Shower, Baby Shower, Event Decor', images: ['/rental/rental16.png'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 17, key: '3d-backdrop-panel-7ft',     name: '3D Backdrop Panel (7ft x 7ft)',     images: ['/rental/rental17.jpg'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 18, key: 'beige-velvet-loveseat',  name: 'Beige Velvet Loveseat', images: ['/rental/rental18.jpg'], fullPrice: 50,  unit: 'item', maxQty: 2 },
  { id: 19, key: 'bride-groom-chairs',     name: 'Wedding – 2pcs Luxury Gold and White Bride and Groom Chairs', images: ['/rental/rental19.jpg'], fullPrice: 100, unit: 'item', maxQty: 1 },
  { id: 20, key: 'white-floral-runner-6ft', name: '6ft White Floral Runner', images: ['/rental/rental20.jpg'], fullPrice: 40, unit: 'item', maxQty: 14 },
  { id: 21, key: 'semicircle-backdrop-drape', name: '4pcs – Semicircular Wedding Backdrop Metal Frame with Drape',    images: ['/rental/rental21.jpg', '/rental/rental22.jpg'], fullPrice: 400, unit: 'item', maxQty: 1 },
  { id: 22, key: 'semicircle-backdrop-frame', name: '4pcs – Semicircular Wedding Backdrop Metal Frame without Drape', images: ['/rental/rental22.jpg'], fullPrice: 200, unit: 'item', maxQty: 1 },
]

// Optional setup fee offered at checkout, keyed by item key
export const SETUP_FEES: Partial<Record<ItemKey, number>> = {
  'backdrop-ivory-drape':         50,
  'wave-drape-set':               50,
  'backdrop-ivory-drape-premium': 75,
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function mergeAirtableItems(
  hardcoded: ExperienceItem[],
  airtableItems: { name: string; price: number; image?: string; maxQty?: number }[],
): ExperienceItem[] {
  const merged = hardcoded.map((ri) => {
    const match = airtableItems.find((p) => p.name === ri.name)
    return match ? { ...ri, fullPrice: match.price } : ri
  })
  let nextId = Math.max(...hardcoded.map((r) => r.id)) + 1
  for (const ai of airtableItems) {
    if (ai.name.startsWith('__')) continue
    if (hardcoded.some((r) => r.name === ai.name)) continue
    merged.push({
      id: nextId++,
      key: slugify(ai.name),
      name: ai.name,
      images: ai.image ? [ai.image] : ['/rental/placeholder.svg'],
      fullPrice: ai.price,
      unit: 'item',
      maxQty: ai.maxQty ?? 1,
    })
  }
  return merged
}

const ITEMS = RENTAL_ITEMS

// ── Delivery helpers ─────────────────────────────────────────
const ORS_KEY          = import.meta.env.VITE_ORS_KEY as string
const BUSINESS_LNG     = -96.6989
const BUSINESS_LAT     = 33.0198
const MAX_DELIVERY_MI  = 200
const RATE_PER_MILE    = 0.75

async function calcDelivery(address: string, zip: string): Promise<{ fee: number; miles: number } | { error: string }> {
  try {
    const coords  = await geocodeAddress(address, zip)
    if (!coords) return { error: 'Address not found in Texas. Please check the address and ZIP code.' }

    const [lng, lat] = coords

    const dirRes  = await fetch(
      `https://api.heigit.org/openrouteservice/v2/directions/driving-car?api_key=${ORS_KEY}&start=${BUSINESS_LNG},${BUSINESS_LAT}&end=${lng},${lat}`
    )
    const dirData = await dirRes.json()
    const meters: number = dirData.features?.[0]?.properties?.segments?.[0]?.distance
    if (!meters) return { error: 'Could not calculate distance. Try a more specific address.' }

    const oneWayMiles = meters / 1609.34
    if (oneWayMiles > MAX_DELIVERY_MI) return { error: `Sorry, we only deliver within ${MAX_DELIVERY_MI} miles. Your location is ${Math.round(oneWayMiles)} miles away.` }

    const totalMiles = oneWayMiles * 4
    const fee = Math.max(20, Math.round(totalMiles * RATE_PER_MILE))
    return { fee, miles: Math.round(oneWayMiles * 10) / 10 }
  } catch {
    return { error: 'Failed to calculate distance. Please try again.' }
  }
}

// ── Checkout helper ──────────────────────────────────────────
interface CheckoutLineItem { name: string; amountCents: number; quantity: number }

async function startCheckout(items: CheckoutLineItem[], paymentType: PaymentType, date: string, time: string): Promise<void> {
  const res  = await fetch('/.netlify/functions/create-checkout', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ agreementVersion: AGREEMENT_VERSION, items, paymentType, date, time }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? 'Could not start checkout. Please try again.')
  if (data.url) window.location.href = data.url
}

// ── Lightbox ─────────────────────────────────────────────────
function Lightbox({ item, onClose }: { item: ExperienceItem; onClose: () => void }): React.ReactElement {
  const [slide, setSlide] = useState<number>(0)
  const prev = useCallback(() => setSlide((s) => (s - 1 + item.images.length) % item.images.length), [item.images.length])
  const next = useCallback(() => setSlide((s) => (s + 1) % item.images.length), [item.images.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft')  prev()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'Escape')     onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next, onClose])

  return (
    <div className="fixed inset-0 bg-[rgba(20,12,4,0.92)] backdrop-blur-sm z-[300] flex items-center justify-center p-4" onClick={onClose}>
      <div className="relative w-full max-w-[820px] bg-dark rounded-[20px] overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button className="absolute top-3 right-3 z-10 bg-black/50 border-none text-off-white text-lg w-9 h-9 rounded-full cursor-pointer flex items-center justify-center hover:bg-black/80 transition-colors" onClick={onClose}>✕</button>
        <div className="w-full aspect-[4/3] overflow-hidden bg-dark-deep">
          <img src={item.images[slide]} alt={item.name} className="w-full h-full object-contain block" />
        </div>
        {item.images.length > 1 && (
          <>
            <button className="absolute top-1/2 left-3 -translate-y-[60%] bg-black/45 border-none text-off-white text-4xl w-12 h-12 rounded-full cursor-pointer flex items-center justify-center hover:bg-gold transition-colors z-10" onClick={prev}>‹</button>
            <button className="absolute top-1/2 right-3 -translate-y-[60%] bg-black/45 border-none text-off-white text-4xl w-12 h-12 rounded-full cursor-pointer flex items-center justify-center hover:bg-gold transition-colors z-10" onClick={next}>›</button>
          </>
        )}
        <div className="flex items-center justify-between px-5 py-3.5 gap-3">
          <span className="text-[15px] font-semibold text-off-white flex-1">{item.name}</span>
          {item.images.length > 1 && (
            <div className="flex gap-1.5">
              {item.images.map((_, i) => (
                <button key={i} className={`w-2 h-2 rounded-full border-none cursor-pointer p-0 transition-colors ${i === slide ? 'bg-gold' : 'bg-white/30'}`} onClick={() => setSlide(i)} />
              ))}
            </div>
          )}
          <span className="text-[13px] text-text-muted whitespace-nowrap">{slide + 1} / {item.images.length}</span>
        </div>
      </div>
    </div>
  )
}

// ── Payment Panel ────────────────────────────────────────────
export function PaymentPanel({ item, onClose, allItems = RENTAL_ITEMS, initialDate = '', initialTime = '09:00' }: { item: ExperienceItem; onClose: () => void; allItems?: ExperienceItem[]; initialDate?: string; initialTime?: string }): React.ReactElement {
  const minQty = item.minQty ?? 1

  // Main item qty
  const [qty,          setQty]         = useState<number>(minQty)
  // For wave-drape-set: 1 = one side ($100), 2 = both sides ($200)
  const [drapeSides,   setDrapeSides]  = useState<1 | 2>(2)
  // Additional items: key -> qty
  const [extras,       setExtras]       = useState<Partial<Record<ItemKey, number>>>({})
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('pickup')
  const [address,      setAddress]      = useState<string>('')
  const [zipCode,      setZipCode]      = useState<string>('')
  const [deliveryInfo, setDeliveryInfo] = useState<{ fee: number; miles: number } | null>(null)
  const [deliveryErr,  setDeliveryErr]  = useState<string>('')
  const [calculating,  setCalculating]  = useState<boolean>(false)
  const [loading,       setLoading]       = useState<boolean>(false)
  const [eventDate,     setEventDate]     = useState<string>(initialDate)
  const [eventTime,     setEventTime]     = useState<string>(initialTime)
  const [showDatePicker,setShowDatePicker]= useState<boolean>(false)
  const [reservedDates, setReservedDates] = useState<string[]>([])
  const [availabilityLoading, setAvailabilityLoading] = useState<boolean>(true)
  const [availabilityError, setAvailabilityError] = useState<string>('')
  const [checkoutError, setCheckoutError] = useState<string>('')
  // Setup add-on: key -> wants setup
  const [setup,         setSetup]         = useState<Partial<Record<ItemKey, boolean>>>({})

  useEffect(() => {
    let active = true
    fetchReservedDates()
      .then((dates) => { if (active) setReservedDates(dates) })
      .catch(() => { if (active) setAvailabilityError('We could not verify availability. Please try again.') })
      .finally(() => { if (active) setAvailabilityLoading(false) })
    return () => { active = false }
  }, [])

  const otherItems = allItems.filter((i) => i.key !== item.key)
  const setupItems = deliveryType !== 'delivery' ? [] : [item, ...otherItems.filter((i) => extras[i.key])].filter((i) => SETUP_FEES[i.key])
  const setupTotal = setupItems.reduce((sum, i) => sum + (setup[i.key] ? (SETUP_FEES[i.key] as number) : 0), 0)

  const effectivePrice  = item.key === 'wave-drape-set' ? Math.round(item.fullPrice / 2) * drapeSides : item.fullPrice
  const rentalTotal = effectivePrice * qty
    + otherItems.reduce((sum, i) => sum + (extras[i.key] ? i.fullPrice * (extras[i.key] as number) : 0), 0)
  const deliveryFee   = deliveryType === 'delivery' && deliveryInfo ? deliveryInfo.fee : 0
  const grandTotal    = rentalTotal + setupTotal + deliveryFee
  const dateIsReserved = Boolean(eventDate && reservedDates.includes(eventDate))
  const [agreed, setAgreed] = useState<boolean>(false)
  const canPay = agreed && Boolean(eventDate) && !dateIsReserved && !availabilityLoading && !availabilityError
    && (deliveryType === 'pickup' || deliveryInfo !== null)

  const openDatePicker = async (): Promise<void> => {
    setAvailabilityLoading(true)
    setAvailabilityError('')
    try {
      setReservedDates(await fetchReservedDates())
      setShowDatePicker(true)
    } catch {
      setAvailabilityError('We could not verify availability. Please try again.')
    } finally {
      setAvailabilityLoading(false)
    }
  }

  const toggleExtra = (key: ItemKey, minQ: number): void => {
    setExtras((prev) => {
      const next = { ...prev }
      if (next[key]) delete next[key]
      else next[key] = minQ
      return next
    })
  }

  const setExtraQty = (key: ItemKey, q: number, max: number, min: number): void => {
    setExtras((prev) => ({ ...prev, [key]: Math.min(max, Math.max(min, q)) }))
  }

  const handleCalc = async (): Promise<void> => {
    if (!address.trim() || !zipCode.trim()) return
    setCalculating(true)
    setDeliveryErr('')
    setDeliveryInfo(null)
    const result = await calcDelivery(address.trim(), zipCode.trim())
    setCalculating(false)
    if ('error' in result) setDeliveryErr(result.error)
    else setDeliveryInfo(result)
  }

  const pay = async (paymentType: 'full' | 'deposit'): Promise<void> => {
    if (!canPay) return
    setLoading(true)
    setCheckoutError('')
    const lineItems: CheckoutLineItem[] = [
      { name: `${item.name}${qty > 1 ? ` × ${qty}` : ''}${setupTotal > 0 ? ' (with setup)' : ''}`, amountCents: Math.round(grandTotal * 100), quantity: 1 },
    ]
    try {
      await startCheckout(lineItems, paymentType, eventDate, eventTime)
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not start checkout. Please try again.')
      setLoading(false)
    }
  }

  const switchDelivery = (type: DeliveryType): void => {
    setDeliveryType(type)
    setDeliveryInfo(null)
    setDeliveryErr('')
    setAddress('')
    setZipCode('')
  }

  return (
    <div className="fixed inset-0 bg-[rgba(20,12,4,0.85)] backdrop-blur-sm z-[400] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-off-white rounded-[20px] w-full max-w-[420px] overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="bg-dark px-6 py-5 flex items-center justify-between">
          <h3 className="text-off-white font-bold text-[17px]">{item.name}</h3>
          <button className="bg-white/10 border-none text-off-white w-8 h-8 rounded-full cursor-pointer flex items-center justify-center hover:bg-white/20 transition-colors" onClick={onClose}>✕</button>
        </div>

        <div className="px-6 py-6 flex flex-col gap-5">

          <div>
            <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">Event Date &amp; Time</label>
            <button
              type="button"
              onClick={() => void openDatePicker()}
              disabled={availabilityLoading}
              className="w-full text-left border border-border-col rounded-[10px] px-3 py-2.5 text-[14px] text-text-dark bg-white hover:border-gold disabled:opacity-60"
            >
              {availabilityLoading ? 'Checking availability…' : eventDate ? `${new Date(`${eventDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${new Date(`2000-01-01T${eventTime}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'Select date & time *'}
            </button>
            {dateIsReserved && <p className="text-red-500 text-[12px] mt-1.5">This date has already been booked. Please choose another date.</p>}
            {availabilityError && (
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p className="text-red-500 text-[12px]">{availabilityError}</p>
                <button type="button" onClick={() => void openDatePicker()} className="text-[12px] font-semibold text-gold underline bg-transparent border-none cursor-pointer">Retry</button>
              </div>
            )}
          </div>

          {/* Sides selector — wave drape set only */}
          {item.key === 'wave-drape-set' && (
            <div>
              <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">Number of Sides</label>
              <div className="flex gap-3">
                <button
                  onClick={() => setDrapeSides(1)}
                  className={`flex-1 py-3 rounded-[12px] border text-[13px] font-semibold transition-colors cursor-pointer ${drapeSides === 1 ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                >
                  <span className="block">One Side</span>
                  <span className={`text-[12px] font-bold ${drapeSides === 1 ? 'text-gold' : 'text-text-muted'}`}>${Math.round(item.fullPrice / 2)}</span>
                </button>
                <button
                  onClick={() => setDrapeSides(2)}
                  className={`flex-1 py-3 rounded-[12px] border text-[13px] font-semibold transition-colors cursor-pointer ${drapeSides === 2 ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                >
                  <span className="block">Both Sides</span>
                  <span className={`text-[12px] font-bold ${drapeSides === 2 ? 'text-gold' : 'text-text-muted'}`}>${item.fullPrice}</span>
                </button>
              </div>
            </div>
          )}

          {/* Quantity — anything with more than one in stock */}
          {item.maxQty > 1 && (
            <div>
              <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">
                {item.unit === 'chair' ? 'Number of Chairs' : 'Quantity'} (min {minQty}, max {item.maxQty})
              </label>
              <div className="flex items-center gap-3">
                <button
                  className="w-9 h-9 rounded-full border border-border-col bg-white flex items-center justify-center text-lg font-bold text-text-dark cursor-pointer hover:border-gold hover:text-gold transition-colors"
                  onClick={() => setQty((q) => Math.max(minQty, q - 1))}
                >−</button>
                <span className="text-[20px] font-bold text-text-dark w-8 text-center">{qty}</span>
                <button
                  className="w-9 h-9 rounded-full border border-border-col bg-white flex items-center justify-center text-lg font-bold text-text-dark cursor-pointer hover:border-gold hover:text-gold transition-colors"
                  onClick={() => setQty((q) => Math.min(item.maxQty, q + 1))}
                >+</button>
              </div>
            </div>
          )}

          {/* Add another item — dropdown */}
          {otherItems.length > 0 && (
            <div>
              <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">Add Another Item</label>

              {/* Dropdown to pick an item */}
              <select
                defaultValue=""
                onChange={(e) => {
                  const key = e.target.value as ItemKey
                  if (!key) return
                  const oi = otherItems.find((o) => o.key === key)
                  if (oi && !extras[key]) toggleExtra(key, oi.minQty ?? 1)
                  e.target.value = ''
                }}
                className="w-full border border-border-col rounded-[10px] px-3 py-2.5 text-[14px] text-text-dark bg-white outline-none focus:border-gold cursor-pointer"
              >
                <option value="" disabled>Select an item…</option>
                {otherItems.filter((oi) => !extras[oi.key]).map((oi) => (
                  <option key={oi.key} value={oi.key}>
                    {oi.name} — {oi.unit === 'chair' ? `$${oi.fullPrice}/chair` : `$${oi.fullPrice}`}
                  </option>
                ))}
              </select>

              {/* Selected extras */}
              {otherItems.filter((oi) => extras[oi.key]).length > 0 && (
                <div className="flex flex-col gap-2 mt-2">
                  {otherItems.filter((oi) => extras[oi.key]).map((oi) => {
                    const oiMin = oi.minQty ?? 1
                    return (
                      <div key={oi.key} className="bg-white border border-border-col rounded-[12px] px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex-1">
                          <p className="text-[13px] font-semibold text-text-dark">{oi.name}</p>
                          <p className="text-[12px] text-text-muted">{oi.unit === 'chair' ? `$${oi.fullPrice}/chair` : `$${oi.fullPrice}`}</p>
                        </div>
                        {oi.maxQty > 1 && (
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button className="w-7 h-7 rounded-full border border-border-col bg-white flex items-center justify-center text-sm font-bold text-text-dark cursor-pointer hover:border-gold hover:text-gold transition-colors" onClick={() => setExtraQty(oi.key, (extras[oi.key] ?? oiMin) - 1, oi.maxQty, oiMin)}>−</button>
                            <span className="text-[14px] font-bold text-text-dark w-6 text-center">{extras[oi.key]}</span>
                            <button className="w-7 h-7 rounded-full border border-border-col bg-white flex items-center justify-center text-sm font-bold text-text-dark cursor-pointer hover:border-gold hover:text-gold transition-colors" onClick={() => setExtraQty(oi.key, (extras[oi.key] ?? oiMin) + 1, oi.maxQty, oiMin)}>+</button>
                          </div>
                        )}
                        <button
                          onClick={() => toggleExtra(oi.key, oiMin)}
                          className="text-text-muted hover:text-red-400 transition-colors bg-transparent border-none cursor-pointer text-[18px] leading-none flex-shrink-0"
                        >×</button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Pickup / Delivery toggle */}
          <div>
            <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">Pickup or Delivery</label>
            <div className="flex gap-3">
              <button
                className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors ${deliveryType === 'pickup' ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-mid hover:border-gold'}`}
                onClick={() => switchDelivery('pickup')}
              >
                Pickup
              </button>
              <button
                className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors ${deliveryType === 'delivery' ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-mid hover:border-gold'}`}
                onClick={() => switchDelivery('delivery')}
              >
                Delivery (+$1/mile)
              </button>
            </div>
            {deliveryType === 'pickup' && (
              <p className="text-[11px] text-text-muted mt-2">Pickup from: 525 N Ave, Plano, TX 75074</p>
            )}
          </div>

          {/* Delivery address input */}
          {deliveryType === 'delivery' && (
            <div>
              <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">Your Address</label>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  placeholder="Street address"
                  value={address}
                  onChange={(e) => { setAddress(e.target.value); setDeliveryInfo(null); setDeliveryErr('') }}
                  className="w-full border border-border-col rounded-[10px] px-3 py-2.5 text-[13px] text-text-dark outline-none focus:border-gold bg-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="ZIP code"
                    value={zipCode}
                    onChange={(e) => { setZipCode(e.target.value); setDeliveryInfo(null); setDeliveryErr('') }}
                    onKeyDown={(e) => { if (e.key === 'Enter') void handleCalc() }}
                    className="flex-1 border border-border-col rounded-[10px] px-3 py-2.5 text-[13px] text-text-dark outline-none focus:border-gold bg-white"
                  />
                  <button
                    onClick={() => void handleCalc()}
                    disabled={calculating || !address.trim() || !zipCode.trim()}
                    className="px-3 py-2.5 bg-gold text-off-white rounded-[10px] text-[12px] font-semibold border-none cursor-pointer hover:bg-gold-dark transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {calculating ? '...' : 'Calculate'}
                  </button>
                </div>
              </div>
              {deliveryErr  && <p className="text-red-500 text-[12px] mt-1.5">{deliveryErr}</p>}
              {deliveryInfo && (
                <p className="text-[12px] text-green-700 mt-1.5 font-medium">
                  {deliveryInfo.miles} miles away ({(deliveryInfo.miles * 2).toFixed(1)} mi round trip) — delivery fee: ${deliveryInfo.fee}
                </p>
              )}
              {!deliveryInfo && !deliveryErr && (
                <p className="text-[11px] text-text-muted mt-1.5">Fee is $0.75/mile · 2 round trips (delivery + pickup) · Max {MAX_DELIVERY_MI} miles one way.</p>
              )}
            </div>
          )}

          {/* Setup add-on — items with a setup fee */}
          {setupItems.map((si) => (
            <div key={si.key}>
              <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider block mb-2">
                {setupItems.length > 1 ? `Setup — ${si.name}` : 'Would you like us to set it up?'}
              </label>
              <div className="flex gap-3">
                <button
                  onClick={() => setSetup((prev) => ({ ...prev, [si.key]: false }))}
                  className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${!setup[si.key] ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-mid hover:border-gold'}`}
                >
                  No Setup
                </button>
                <button
                  onClick={() => setSetup((prev) => ({ ...prev, [si.key]: true }))}
                  className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${setup[si.key] ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-mid hover:border-gold'}`}
                >
                  Yes, Setup (+${SETUP_FEES[si.key]})
                </button>
              </div>
            </div>
          ))}

          {/* Price summary */}
          <div className="bg-cream rounded-[12px] px-4 py-4 flex flex-col gap-1.5">
            <div className="flex justify-between text-[14px]">
              <span className="text-text-muted">
                {item.unit === 'chair'
                  ? `$${item.fullPrice} × ${qty} chair${qty > 1 ? 's' : ''}`
                  : item.maxQty > 1
                    ? `$${item.fullPrice} × ${qty}`
                    : item.key === 'wave-drape-set'
                    ? `${drapeSides === 1 ? 'One side' : 'Both sides'}`
                    : 'Rental price'}
              </span>
              <span className="font-semibold text-text-dark">${rentalTotal}</span>
            </div>
            {setupTotal > 0 && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">Setup</span>
                <span className="font-semibold text-text-dark">${setupTotal}</span>
              </div>
            )}

            {checkoutError && <p role="alert" className="text-red-500 text-[12px]">{checkoutError}</p>}
            {deliveryFee > 0 && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">Delivery ({deliveryInfo!.miles} mi)</span>
                <span className="font-semibold text-text-dark">${deliveryFee}</span>
              </div>
            )}
            <div className="border-t border-border-col mt-1 pt-2 flex justify-between text-[15px]">
              <span className="font-bold text-text-dark">Total</span>
              <span className="font-bold text-text-dark">${grandTotal}</span>
            </div>
          </div>

          {/* Payment buttons */}
          <RentalAgreement agreed={agreed} onChange={setAgreed} />

          <div className="flex flex-col gap-2">
            <button
              className="w-full py-3 rounded-pill bg-gold text-off-white font-semibold text-[14px] border-none cursor-pointer hover:bg-gold-dark transition-colors disabled:opacity-50"
              disabled={loading || !canPay}
              onClick={() => void pay('full')}
            >
              {loading ? 'Redirecting…' : 'Pay Full'}
            </button>
            <button
              className="w-full py-3 rounded-pill bg-white text-gold font-semibold text-[14px] border border-gold cursor-pointer hover:bg-gold hover:text-off-white transition-colors disabled:opacity-50"
              disabled={loading || !canPay}
              onClick={() => void pay('deposit')}
            >
              {loading ? 'Redirecting…' : 'Pay 50% Deposit'}
            </button>
          </div>

          <p className="text-[11px] text-text-muted text-center">Secure payment powered by Stripe</p>
        </div>
      </div>
      {showDatePicker && (
        <DateTimePicker
          initialDate={eventDate}
          initialTime={eventTime}
          reservedDates={reservedDates}
          onConfirm={(date, time) => { setEventDate(date); setEventTime(time); setShowDatePicker(false) }}
          onCancel={() => setShowDatePicker(false)}
        />
      )}
    </div>
  )
}

// ── Main ─────────────────────────────────────────────────────
export default function Experience(): React.ReactElement {
  const [lightboxItem, setLightboxItem] = useState<ExperienceItem | null>(null)
  const [payItem,      setPayItem]      = useState<ExperienceItem | null>(null)
  const [showAll,      setShowAll]      = useState<boolean>(false)
  const [isMobile,     setIsMobile]     = useState<boolean>(window.innerWidth < 768)
  const [dynamicItems, setDynamicItems] = useState<ExperienceItem[]>(RENTAL_ITEMS)

  useEffect(() => {
    const onResize = (): void => {
      setIsMobile(window.innerWidth < 768)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    fetchItemPrices().then((prices) => {
      if (!prices.length) return
      setDynamicItems(mergeAirtableItems(RENTAL_ITEMS, prices))
    }).catch(() => { /* fallback to hardcoded */ })
  }, [])

  const LIMIT        = isMobile ? 4 : 9
  const visibleItems = showAll ? dynamicItems : dynamicItems.slice(0, LIMIT)

  return (
    <>
      <section className="bg-dark px-12 tab:px-6 mob:px-4 py-16 tab:py-12 mob:py-10 text-center" id="rentals">
        <h2 className="text-4xl mob:text-2xl font-bold text-off-white mb-3 tracking-tight">Rentals</h2>
        <p className="text-[14px] text-white/50 leading-relaxed mb-12 tab:mb-10 mob:mb-8">
          Browse our curated collection of premium rental pieces<br />
          everything you need to bring your vision to life.
        </p>

        <div className="grid grid-cols-3 tab:grid-cols-2 mob:grid-cols-1 gap-6 max-w-[1000px] mx-auto">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="relative rounded-card overflow-hidden cursor-pointer group"
              onClick={() => setLightboxItem(item)}
            >
              <div className="h-[360px] tab:h-[280px] mob:h-[220px] overflow-hidden">
                <img src={item.images[0]} alt={item.name} className="w-full h-full object-cover block transition-transform duration-500 group-hover:scale-105" />
              </div>

              {/* Overlay */}
              <div
                className="absolute bottom-0 left-0 right-0 p-5"
                style={{ background: 'linear-gradient(to top, rgba(30,21,8,0.92) 0%, rgba(30,21,8,0) 100%)' }}
              >
                <div className="flex items-end justify-between gap-3">
                  <div className="text-left">
                    <p className="text-[15px] mob:text-[13px] font-semibold text-off-white">{item.name}</p>
                    <p className="text-[13px] text-gold font-bold mt-0.5">
                      {item.unit === 'chair' ? `$${item.fullPrice} / chair` : `$${item.fullPrice}`}
                    </p>
                  </div>
                  <button
                    className="flex items-center gap-2 px-3 py-2 pl-[18px] mob:px-2 mob:py-1.5 mob:pl-3 mob:text-[12px] rounded-pill bg-gold border-none text-off-white text-[13px] font-semibold cursor-pointer hover:bg-gold-dark transition-colors whitespace-nowrap"
                    onClick={(e) => { e.stopPropagation(); setPayItem(item) }}
                  >
                    Book Now
                    <span className="w-7 h-7 rounded-full flex items-center justify-center bg-white/20">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {dynamicItems.length > LIMIT && (
          <button
            onClick={() => setShowAll((p) => !p)}
            className="mt-10 px-8 py-3 rounded-pill border border-gold text-gold font-semibold text-[14px] bg-transparent cursor-pointer hover:bg-gold hover:text-off-white transition-colors"
          >
            {showAll ? 'See Less' : `See More (${dynamicItems.length - LIMIT} more)`}
          </button>
        )}
      </section>

      {lightboxItem && <Lightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />}
      {payItem      && <PaymentPanel item={payItem}  onClose={() => setPayItem(null)} allItems={dynamicItems} />}
    </>
  )
}
