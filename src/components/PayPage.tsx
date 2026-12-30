import React, { useState, useEffect } from 'react'
import { RENTAL_ITEMS, SETUP_FEES, mergeAirtableItems } from './Experience'
import { fetchItemPrices } from '../lib/airtable'
import { geocodeAddress } from '../lib/geocode'
import RentalAgreement, { AGREEMENT_VERSION } from './RentalAgreement'

const ORS_KEY         = import.meta.env.VITE_ORS_KEY as string
const BUSINESS_LNG    = -96.6989
const BUSINESS_LAT    = 33.0198
const RATE_PER_MILE   = 0.75
const MAX_DELIVERY_MI = 200

function cleanAddress(raw: string): string {
  return raw
    .replace(/\b(apt|apartment|unit|suite|ste|#)\s*[\w-]+/gi, '') // remove apt/unit numbers
    .replace(/\bAve(nue)?\b/gi, 'Ave')
    .replace(/\bSt(reet)?\b/gi,  'St')
    .replace(/\bDr(ive)?\b/gi,   'Dr')
    .replace(/\bRd\b/gi,         'Rd')
    .replace(/\bBlvd\b/gi,       'Blvd')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

async function calcDelivery(address: string, zip: string, freeWithinMiles = 0): Promise<{ fee: number; miles: number } | { error: string }> {
  try {
    const cleaned = cleanAddress(address)
    const coords  = await geocodeAddress(cleaned, zip.trim())
    if (!coords) return { error: 'Address not found in Texas. Please check the address and ZIP code.' }

    const [lng, lat] = coords
    const dirRes  = await fetch(
      `https://api.heigit.org/openrouteservice/v2/directions/driving-car?api_key=${ORS_KEY}&start=${BUSINESS_LNG},${BUSINESS_LAT}&end=${lng},${lat}`
    )
    const dirData = await dirRes.json()
    const meters: number = dirData.features?.[0]?.properties?.segments?.[0]?.distance
    if (!meters) return { error: 'Could not calculate distance. Try a more specific address.' }

    const oneWayMiles = meters / 1609.34
    if (oneWayMiles > MAX_DELIVERY_MI) return { error: `Sorry, we only deliver within ${MAX_DELIVERY_MI} miles. You are ${Math.round(oneWayMiles)} miles away.` }

    // Free within threshold (e.g. packages get first 10 miles free)
    if (freeWithinMiles > 0 && oneWayMiles <= freeWithinMiles) {
      return { fee: 0, miles: Math.round(oneWayMiles * 10) / 10 }
    }

    // 2 round trips: deliver items + pick up items
    const totalMiles = oneWayMiles * 4
    const fee = Math.max(20, Math.round(totalMiles * RATE_PER_MILE))
    return { fee, miles: Math.round(oneWayMiles * 10) / 10 }
  } catch {
    return { error: 'Failed to calculate distance. Please try again.' }
  }
}

async function startCheckout(
  amountCents: number,
  label:       string,
  date:        string,
  time:        string,
  location:    string,
  clientName:  string,
  paymentType: 'full' | 'deposit',
  itemNames:   string[],
  balance:     boolean,
  tipCents:    number,
): Promise<void> {
  const res  = await fetch('/.netlify/functions/create-checkout', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      items:       [{ name: label, amountCents, quantity: 1 }],
      paymentType,
      date,
      time,
      location,
      clientName,
      itemNames,
      balance,
      tipCents,
      agreementVersion: balance ? undefined : AGREEMENT_VERSION,
    }),
  })
  const data = await res.json()
  if (!res.ok || !data.url) throw new Error(data.error ?? 'Could not start checkout. Please try again.')
  window.location.href = data.url
}

// Today's date and the current time in Dallas, in the formats the date and time inputs use
const dallasToday = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
const dallasTime  = (): string => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit' })

export default function PayPage(): React.ReactElement {
  const params     = new URLSearchParams(window.location.search)
  const items      = params.getAll('item')
  const images     = params.getAll('image')
  const totalParam          = params.get('total')             ? Number(params.get('total'))             : null
  const amountParam         = params.get('amount')            ? Number(params.get('amount'))            : null
  const freeDeliveryMiles   = params.get('freeDeliveryMiles') ? Number(params.get('freeDeliveryMiles')) : 0
  const noteParam    = params.get('note')   ?? ''

  const [clientName,    setClientName]    = useState<string>('')
  const [date,          setDate]          = useState<string>(params.get('date') ?? '')
  const [time,          setTime]          = useState<string>(params.get('time') ?? '')
  const [location,      setLocation]      = useState<string>(params.get('location') ?? '')
  const [deliveryType,  setDeliveryType]  = useState<'pickup' | 'delivery'>(freeDeliveryMiles > 0 ? 'delivery' : 'pickup')
  const [address,       setAddress]       = useState<string>('')
  const [zipCode,       setZipCode]       = useState<string>('')
  const [deliveryInfo,  setDeliveryInfo]  = useState<{ fee: number; miles: number } | null>(null)
  const [deliveryErr,   setDeliveryErr]   = useState<string>('')
  const [calculating,   setCalculating]   = useState<boolean>(false)
  const [loading,       setLoading]       = useState<boolean>(false)
  const [dynamicItems,  setDynamicItems]  = useState(RENTAL_ITEMS)
  const [tipChoice,     setTipChoice]     = useState<'none' | '10' | '25' | '50' | 'custom'>('none')
  const [customTip,     setCustomTip]     = useState<string>('')

  useEffect(() => {
    fetchItemPrices().then((prices) => {
      if (!prices.length) return
      setDynamicItems(mergeAirtableItems(RENTAL_ITEMS, prices))
    }).catch(() => {})
  }, [])
  const [error,         setError]         = useState<string>('')
  // Setup add-on: item name -> wants setup
  const [setup,         setSetup]         = useState<Record<string, boolean>>({})

  const isBalanceMode = amountParam !== null
  const customTipAmount = Number(customTip)
  const tipAmount = !isBalanceMode || tipChoice === 'none'
    ? 0
    : tipChoice === 'custom'
      ? Number.isFinite(customTipAmount) && customTipAmount > 0 && customTipAmount <= 5000 ? customTipAmount : 0
      : Number(tipChoice)
  const tipCents = Math.round(tipAmount * 100)
  const invalidCustomTip = isBalanceMode && tipChoice === 'custom' && customTip !== ''
    && (!Number.isFinite(customTipAmount) || customTipAmount < 0 || customTipAmount > 5000)
  const setupItems    = isBalanceMode || deliveryType !== 'delivery' ? [] : items.flatMap((name) => {
    const ri  = RENTAL_ITEMS.find((r) => r.name === name)
    const fee = ri ? SETUP_FEES[ri.key] : undefined
    return fee ? [{ name, fee }] : []
  })
  const setupTotal    = setupItems.reduce((sum, si) => sum + (setup[si.name] ? si.fee : 0), 0)
  const rentalPrice   = totalParam ?? 0
  const deliveryFee   = deliveryType === 'delivery' && deliveryInfo ? deliveryInfo.fee : 0
  const grandTotal    = rentalPrice + setupTotal + deliveryFee
  const deliveryReady = deliveryType === 'pickup'
                        || (address.trim() !== '' && zipCode.trim() !== '' && deliveryInfo !== null)
  const [agreed, setAgreed] = useState<boolean>(false)
  const canPay        = clientName.trim() !== '' && (isBalanceMode
                        ? true
                        : agreed && date.trim() !== '' && time.trim() !== '' && location.trim() !== '' && deliveryReady)

  const handleCalcDelivery = async (): Promise<void> => {
    if (!address.trim() && !zipCode.trim()) return
    setCalculating(true)
    setDeliveryErr('')
    setDeliveryInfo(null)
    const result = await calcDelivery(address.trim(), zipCode.trim(), freeDeliveryMiles)
    if ('error' in result) setDeliveryErr(result.error)
    else setDeliveryInfo(result)
    setCalculating(false)
  }

  const switchDelivery = (type: 'pickup' | 'delivery'): void => {
    setDeliveryType(type)
    setDeliveryInfo(null)
    setDeliveryErr('')
    setAddress('')
    setZipCode('')
  }

  const handlePay = async (paymentType: 'full' | 'deposit'): Promise<void> => {
    if (!canPay) return
    setLoading(true)
    setError('')
    try {
      const label      = `Amnnat Decor – ${clientName || items.join(', ') || 'Booking'}`
      const amountCents = isBalanceMode
        ? Math.round((amountParam as number) * 100)
        : Math.round(grandTotal * 100)
      const itemNames  = items.map((name) => setup[name] && setupItems.some((si) => si.name === name) ? `${name} (with setup)` : name)
      await startCheckout(amountCents, label, date, time, location, clientName, paymentType, itemNames, isBalanceMode, tipCents)
    } catch {
      setError('Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  const inputClass = 'w-full min-w-0 border border-border-col rounded-[10px] px-3 py-2.5 text-[14px] mob:text-[16px] text-text-dark outline-none focus:border-gold bg-white transition-colors'

  return (
    <div className="min-h-screen bg-cream flex flex-col items-center justify-center px-4 mob:px-3 py-12">

      {/* Brand */}
      <div className="text-center mb-8">
        <img
          src="/logo.png"
          alt="Amnnat Decor"
          className="w-14 h-14 rounded-full border-2 border-gold mx-auto mb-3 cursor-pointer"
          onClick={() => { window.location.href = '/' }}
        />
        <h1 className="text-[26px] mob:text-[22px] font-bold text-text-dark">{isBalanceMode ? 'Pay Remaining Balance' : 'Complete Booking'}</h1>
        <p className="text-text-muted text-[14px] mt-1">Secure payment powered by Stripe</p>
      </div>

      <div className="w-full max-w-[460px] bg-white rounded-[20px] shadow-sm border border-border-col px-6 mob:px-4 py-7 flex flex-col gap-5">

        {/* Item images grid */}
        {images.length > 0 && (
          <div className={`grid gap-3 ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {images.map((src, i) => {
              const itemName   = items[i] ?? ''
              const rentalItem = dynamicItems.find((r) => r.name === itemName)
              const priceLabel = rentalItem
                ? rentalItem.unit === 'chair'
                  ? `$${rentalItem.fullPrice}/chair`
                  : `$${rentalItem.fullPrice}`
                : null
              return (
                <div key={i} className="rounded-[12px] overflow-hidden border border-border-col">
                  <img src={src} alt={itemName} className="w-full h-[160px] object-cover block" />
                  {itemName && (
                    <div className="px-3 py-2 bg-cream flex items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold text-text-dark">{itemName}</p>
                      {priceLabel && <p className="text-[12px] font-bold text-gold whitespace-nowrap">{priceLabel}</p>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Summary info */}
        {(items.length > 0 && images.length === 0 || noteParam) && (
          <div className="bg-cream rounded-[12px] px-4 py-4 flex flex-col gap-1.5">
            {items.length > 0 && images.length === 0 && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">{items.length === 1 ? 'Item' : 'Items'}</span>
                <span className="font-semibold text-text-dark text-right">{items.join(', ')}</span>
              </div>
            )}
            {noteParam && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">Note</span>
                <span className="font-semibold text-text-dark">{noteParam}</span>
              </div>
            )}
          </div>
        )}

        {/* Event details */}
        <div className="flex flex-col gap-3">
          <p className="text-[12px] font-bold text-text-muted uppercase tracking-wider">
            {isBalanceMode ? 'Your Name' : 'Event Details'}
          </p>

          <div>
            <label className="text-[12px] text-text-muted block mb-1">Your Name *</label>
            <input type="text" placeholder="Full name" value={clientName}
              onChange={(e) => setClientName(e.target.value)} className={inputClass} />
          </div>

          {!isBalanceMode && (
            <>
              <div className="grid grid-cols-2 mob:grid-cols-1 gap-3">
                <div className="min-w-0">
                  <label className="text-[12px] text-text-muted block mb-1">Date *</label>
                  <input type="date" value={date}
                    min={dallasToday()}
                    onChange={(e) => setDate(e.target.value)} className={inputClass} />
                </div>
                <div className="min-w-0">
                  <label className="text-[12px] text-text-muted block mb-1">Time *</label>
                  <input type="time" value={time}
                    min={date === dallasToday() ? dallasTime() : undefined}
                    onChange={(e) => setTime(e.target.value)} className={inputClass} />
                </div>
              </div>

              <div>
                <label className="text-[12px] text-text-muted block mb-1">Location / Venue *</label>
                <input type="text" placeholder="Venue name or address" value={location}
                  onChange={(e) => setLocation(e.target.value)} className={inputClass} />
              </div>
            </>
          )}
        </div>

        {/* Pickup or Delivery — hidden in balance mode */}
        {!isBalanceMode && (
          <div>
            <p className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-2">Delivery</p>
            {!freeDeliveryMiles && (
              <div className="flex gap-3 mb-3">
                <button
                  className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${deliveryType === 'pickup' ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                  onClick={() => switchDelivery('pickup')}
                >Pickup</button>
                <button
                  className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${deliveryType === 'delivery' ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                  onClick={() => switchDelivery('delivery')}
                >Delivery</button>
              </div>
            )}
            {deliveryType === 'pickup' && (
              <p className="text-[12px] text-text-muted">You will pick up and return the items yourself.</p>
            )}
            {deliveryType === 'delivery' && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="Street address *" value={address}
                    onChange={(e) => setAddress(e.target.value)} className={inputClass} />
                  <input type="text" placeholder="ZIP code *" value={zipCode}
                    onChange={(e) => setZipCode(e.target.value)} className={inputClass} />
                </div>
                <button
                  onClick={() => void handleCalcDelivery()}
                  disabled={calculating || (!address.trim() && !zipCode.trim())}
                  className="w-full py-2.5 rounded-[10px] border border-gold text-gold font-semibold text-[13px] bg-white cursor-pointer hover:bg-gold hover:text-off-white transition-colors disabled:opacity-50"
                >{calculating ? 'Calculating…' : 'Calculate Delivery Fee'}</button>
                {deliveryErr  && <p className="text-red-500 text-[12px]">{deliveryErr}</p>}
                {deliveryInfo && (
                  <p className="text-[12px] text-green-600 font-semibold">
                    {deliveryInfo.miles} mi away · 2 round trips · Delivery fee: {deliveryInfo.fee === 0 ? 'Free' : `$${deliveryInfo.fee}`}
                  </p>
                )}
                {!deliveryInfo && !deliveryErr && (
                  <p className="text-[11px] text-text-muted">
                    {freeDeliveryMiles > 0
                      ? `Free within ${freeDeliveryMiles} miles · Beyond that: $0.75/mile · 2 round trips · Max ${MAX_DELIVERY_MI} miles`
                      : `Rate: $0.75/mile · 2 round trips (delivery + pickup) · Max ${MAX_DELIVERY_MI} miles`}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Setup add-on — items with a setup fee */}
        {setupItems.map((si) => (
          <div key={si.name}>
            <p className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-2">
              {setupItems.length > 1 ? `Setup — ${si.name}` : 'Would you like us to set it up?'}
            </p>
            <div className="flex gap-3">
              <button
                className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${!setup[si.name] ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                onClick={() => setSetup((prev) => ({ ...prev, [si.name]: false }))}
              >No Setup</button>
              <button
                className={`flex-1 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${setup[si.name] ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                onClick={() => setSetup((prev) => ({ ...prev, [si.name]: true }))}
              >Yes, Setup (+${si.fee})</button>
            </div>
          </div>
        ))}

        {/* Price summary */}
        {isBalanceMode ? (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-2">Optional tip</p>
              <div className="grid grid-cols-4 gap-2" role="group" aria-label="Choose an optional tip">
                {(['none', '10', '25', '50'] as const).map((choice) => {
                  const label = choice === 'none' ? 'No tip' : `$${choice}`
                  return (
                    <button
                      key={choice}
                      type="button"
                      aria-pressed={tipChoice === choice}
                      onClick={() => setTipChoice(choice)}
                      className={`min-w-0 px-2 py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${tipChoice === choice ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                aria-pressed={tipChoice === 'custom'}
                onClick={() => setTipChoice('custom')}
                className={`mt-2 w-full py-2.5 rounded-[10px] border text-[13px] font-semibold transition-colors cursor-pointer ${tipChoice === 'custom' ? 'bg-dark border-dark text-off-white' : 'bg-white border-border-col text-text-dark hover:border-gold'}`}
              >
                Custom amount
              </button>
              {tipChoice === 'custom' && (
                <div className="mt-2">
                  <label htmlFor="custom-tip" className="text-[12px] text-text-muted block mb-1">Custom tip (USD)</label>
                  <div className="flex items-center border border-border-col rounded-[10px] px-3 bg-white focus-within:border-gold">
                    <span className="text-[14px] text-text-muted">$</span>
                    <input
                      id="custom-tip"
                      type="number"
                      min="0"
                      max="5000"
                      step="0.01"
                      inputMode="decimal"
                      placeholder="Enter amount"
                      value={customTip}
                      onChange={(e) => setCustomTip(e.target.value)}
                      className="w-full min-w-0 border-none outline-none px-2 py-2.5 text-[14px] text-text-dark bg-transparent"
                    />
                  </div>
                  {invalidCustomTip && <p className="text-red-500 text-[12px] mt-1">Enter a tip from $0 to $5,000.</p>}
                </div>
              )}
            </div>
            <div className="bg-cream rounded-[12px] px-4 py-4 flex flex-col gap-1.5">
              <div className="flex justify-between items-center text-[14px]">
                <span className="text-text-muted">Remaining Balance</span>
                <span className="font-semibold text-text-dark">${(amountParam as number).toFixed(2)}</span>
              </div>
              {tipAmount > 0 && (
                <div className="flex justify-between items-center text-[14px]">
                  <span className="text-text-muted">Optional tip</span>
                  <span className="font-semibold text-text-dark">${tipAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="border-t border-border-col mt-1 pt-2 flex justify-between items-center">
                <span className="font-bold text-text-dark text-[15px]">Total</span>
                <span className="font-bold text-gold text-[20px]">${((amountParam as number) + tipAmount).toFixed(2)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-cream rounded-[12px] px-4 py-4 flex flex-col gap-1.5">
            {rentalPrice > 0 && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">Rental</span>
                <span className="font-semibold text-text-dark">${rentalPrice}</span>
              </div>
            )}
            {setupTotal > 0 && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">Setup</span>
                <span className="font-semibold text-text-dark">${setupTotal}</span>
              </div>
            )}
            {deliveryFee > 0 && (
              <div className="flex justify-between text-[14px]">
                <span className="text-text-muted">Delivery ({deliveryInfo!.miles} mi × 4)</span>
                <span className="font-semibold text-text-dark">${deliveryFee}</span>
              </div>
            )}
            <div className={`flex justify-between text-[15px] ${rentalPrice > 0 || setupTotal > 0 || deliveryFee > 0 ? 'border-t border-border-col pt-2 mt-1' : ''}`}>
              <span className="font-bold text-text-dark">Grand Total</span>
              <span className="font-bold text-gold">${grandTotal.toFixed(2)}</span>
            </div>
          </div>
        )}

        {error && <p className="text-red-500 text-[13px]">{error}</p>}

        {!isBalanceMode && deliveryType === 'delivery' && (
          <>
            {(!address.trim() || !zipCode.trim()) && (
              <p className="text-red-500 text-[12px] text-center">Street address and ZIP code are required for delivery.</p>
            )}
            {address.trim() && zipCode.trim() && !deliveryInfo && (
              <p className="text-[12px] text-text-muted text-center">Please calculate your delivery fee to continue.</p>
            )}
          </>
        )}

        {!isBalanceMode && <RentalAgreement agreed={agreed} onChange={setAgreed} />}

        {/* Payment buttons */}
        <div className="flex flex-col gap-2">
          {isBalanceMode ? (
            <button
              onClick={() => void handlePay('full')}
              disabled={loading || !canPay || invalidCustomTip}
              className="w-full py-3 rounded-pill bg-gold text-off-white font-semibold text-[14px] border-none cursor-pointer hover:bg-gold-dark transition-colors disabled:opacity-50"
            >
              {loading ? 'Redirecting…' : tipAmount > 0 ? `Pay Balance + $${tipAmount.toFixed(2)} Tip` : 'Pay Remaining Balance'}
            </button>
          ) : (
            <>
              <button
                onClick={() => void handlePay('full')}
                disabled={loading || !canPay}
                className="w-full py-3 rounded-pill bg-gold text-off-white font-semibold text-[14px] border-none cursor-pointer hover:bg-gold-dark transition-colors disabled:opacity-50"
              >
                {loading ? 'Redirecting…' : 'Pay Full'}
              </button>
              <button
                onClick={() => void handlePay('deposit')}
                disabled={loading || !canPay}
                className="w-full py-3 rounded-pill bg-white text-gold font-semibold text-[14px] border border-gold cursor-pointer hover:bg-gold hover:text-off-white transition-colors disabled:opacity-50"
              >
                {loading ? 'Redirecting…' : 'Pay 50% Deposit'}
              </button>
            </>
          )}
        </div>

        <p className="text-[11px] text-text-muted text-center">
          Your payment is processed securely by Stripe.<br />
          You will receive a confirmation email after payment.
        </p>
      </div>
    </div>
  )
}
