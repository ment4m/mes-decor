import Stripe from 'stripe'
import type { Handler } from '@netlify/functions'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string)
const airtableToken = process.env.VITE_AIRTABLE_TOKEN as string
const airtableBase = process.env.VITE_AIRTABLE_BASE_ID as string
const airtableTable = process.env.VITE_AIRTABLE_TABLE_ID as string

interface LineItem {
  name:       string
  amountCents: number  // unit amount in cents
  quantity:   number
}

interface CheckoutBody {
  items:       LineItem[]
  paymentType: 'full' | 'deposit'
  date?:       string
  time?:       string
  location?:   string
  clientName?: string
  itemNames?:  string[]
  balance?:    boolean
  tipCents?:   number
  agreementVersion?: string
}

async function isDateReserved(date: string): Promise<boolean> {
  if (!airtableToken || !airtableBase || !airtableTable) {
    throw new Error('Booking availability is not configured')
  }

  const params = new URLSearchParams({
    filterByFormula: `AND({Status}="Reserved",IS_SAME({Date},'${date}','day'))`,
    maxRecords: '1',
  })
  const response = await fetch(`https://api.airtable.com/v0/${airtableBase}/${airtableTable}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${airtableToken}` },
  })
  if (!response.ok) throw new Error(`Airtable availability check failed (${response.status})`)
  const result = await response.json() as { records?: { id: string }[] }
  return Boolean(result.records?.length)
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' }
  }

  try {
    const { items, paymentType, date, time, location, clientName, itemNames, balance, tipCents = 0, agreementVersion }: CheckoutBody = JSON.parse(event.body ?? '{}')
    if (!items?.length) return { statusCode: 400, body: 'Invalid request' }
    if (!balance && !date) return { statusCode: 400, body: JSON.stringify({ error: 'Choose an event date to continue.' }) }
    if (!balance && !agreementVersion) return { statusCode: 400, body: JSON.stringify({ error: 'Please accept the Rental Agreement to continue.' }) }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { statusCode: 400, body: JSON.stringify({ error: 'Invalid event date.' }) }
    if (!Number.isSafeInteger(tipCents) || tipCents < 0 || tipCents > 500000 || (!balance && tipCents > 0)) {
      return { statusCode: 400, body: 'Invalid tip amount' }
    }

    if (!balance && date && await isDateReserved(date)) {
      return { statusCode: 409, body: JSON.stringify({ error: 'This date has already been booked. Please choose another date.' }) }
    }

    const isDeposit = paymentType === 'deposit'

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items.map((i) => ({
      price_data: {
        currency:     'usd',
        unit_amount:  isDeposit ? Math.round(i.amountCents * 0.5) : i.amountCents,
        product_data: {
          name: isDeposit ? `${i.name} – 50% Deposit` : i.name,
        },
      },
      quantity: i.quantity,
    }))
    if (balance && tipCents > 0) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          unit_amount: tipCents,
          product_data: { name: 'Optional tip' },
        },
        quantity: 1,
      })
    }

    // Build success URL with event details so the confirmation page can show them
    const successParams = new URLSearchParams()
    if (date)       successParams.set('date',     date)
    if (time)       successParams.set('time',     time)
    if (location)   successParams.set('location', location)
    if (clientName) successParams.set('name',     clientName)
    items.forEach((i) => successParams.append('item', i.name))

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items:   lineItems,
      mode:         'payment',
      metadata:     { date: date ?? '', time: time ?? '', location: location ?? '', clientName: clientName ?? '', items: (itemNames ?? items.map((i) => i.name)).join(', '), paymentType, balance: balance ? 'true' : '', tipCents: String(tipCents), agreementVersion: agreementVersion ?? '', agreedAt: balance ? '' : new Date().toISOString() },
      success_url:  `${event.headers.origin}/payment-success?${successParams.toString()}`,
      cancel_url:   `${event.headers.origin}/#rentals`,
    })

    return { statusCode: 200, body: JSON.stringify({ url: session.url }) }
  } catch (err) {
    console.error(err)
    return { statusCode: 500, body: 'Internal Server Error' }
  }
}
