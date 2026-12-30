import Stripe from 'stripe'
import type { Handler } from '@netlify/functions'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string)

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
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' }
  }

  try {
    const { items, paymentType, date, time, location, clientName, itemNames, balance, tipCents = 0 }: CheckoutBody = JSON.parse(event.body ?? '{}')
    if (!items?.length) return { statusCode: 400, body: 'Invalid request' }
    if (!Number.isSafeInteger(tipCents) || tipCents < 0 || tipCents > 500000 || (!balance && tipCents > 0)) {
      return { statusCode: 400, body: 'Invalid tip amount' }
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
      metadata:     { date: date ?? '', time: time ?? '', location: location ?? '', clientName: clientName ?? '', items: (itemNames ?? items.map((i) => i.name)).join(', '), paymentType, balance: balance ? 'true' : '', tipCents: String(tipCents) },
      success_url:  `${event.headers.origin}/payment-success?${successParams.toString()}`,
      cancel_url:   `${event.headers.origin}/#rentals`,
    })

    return { statusCode: 200, body: JSON.stringify({ url: session.url }) }
  } catch (err) {
    console.error(err)
    return { statusCode: 500, body: 'Internal Server Error' }
  }
}
