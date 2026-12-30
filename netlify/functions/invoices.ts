import { connectLambda, getStore } from '@netlify/blobs'
import type { Handler } from '@netlify/functions'
import { buildInvoicePdf } from './lib/invoice-pdf'

interface InvoiceLine {
  description: string
  quantity: number
  rate: number
}

interface InvoiceRecord {
  id: string
  invoiceNumber: string
  status: 'Draft' | 'Sent' | 'Paid' | 'Void'
  createdAt: string
  updatedAt: string
  invoiceDate: string
  dueDate: string
  seller: { name: string; email: string; phone: string; address: string; website: string }
  customer: { name: string; email: string; phone: string; address: string }
  items: InvoiceLine[]
  taxRate: number
  paymentInstructions: string
  notes: string
  subtotalCents: number
  taxCents: number
  totalCents: number
  balanceDueCents: number
}

const STORE_NAME = 'amnnat-invoices'
const allowedStatuses = new Set<InvoiceRecord['status']>(['Draft', 'Sent', 'Paid', 'Void'])

function respond(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(body),
  }
}

function isAdmin(headers: Record<string, string | undefined>): boolean {
  const expected = process.env.ADMIN_PASSWORD
  return Boolean(expected && headers['x-admin-password'] === expected)
}

const FIRST_NUMBER = 1001

// Claims the next number. A "number:" entry is only written if it does not exist yet, so two
// invoices can't share a number, and numbers are not reused if an invoice is deleted.
async function claimNumber(store: ReturnType<typeof getStore>, id: string): Promise<number> {
  const { blobs } = await store.list({ prefix: 'number:' })
  let next = Math.max(FIRST_NUMBER - 1, ...blobs.map(({ key }) => Number(key.slice('number:'.length)))) + 1
  for (let attempt = 0; attempt < 20; attempt++, next++) {
    const { modified } = await store.set(`number:${next}`, id, { onlyIfNew: true })
    if (modified) return next
  }
  throw new Error('Could not assign an invoice number')
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function normalizeInvoice(input: Partial<InvoiceRecord>, id: string): InvoiceRecord | null {
  const customerName = input.customer?.name?.trim()
  if (!customerName || !isValidDate(input.invoiceDate) || !isValidDate(input.dueDate)) return null
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) return null

  const items: InvoiceLine[] = []
  for (const line of input.items) {
    const description = typeof line.description === 'string' ? line.description.trim().slice(0, 240) : ''
    const quantity = Number(line.quantity)
    const rate = Number(line.rate)
    if (!description || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000 || !Number.isFinite(rate) || rate < 0 || rate > 10000000) return null
    items.push({ description, quantity, rate })
  }

  const taxRate = Number(input.taxRate ?? 0)
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return null
  const subtotalCents = items.reduce((sum, line) => sum + Math.round(line.quantity * line.rate * 100), 0)
  const taxCents = Math.round(subtotalCents * taxRate / 100)
  const totalCents = subtotalCents + taxCents
  const now = new Date().toISOString()

  return {
    id,
    invoiceNumber: `AMN-${new Date(`${input.invoiceDate}T00:00:00`).getFullYear()}-`, // the number is added when saved
    status: 'Draft',
    createdAt: now,
    updatedAt: now,
    invoiceDate: input.invoiceDate,
    dueDate: input.dueDate,
    seller: {
      name: input.seller?.name?.trim().slice(0, 120) || 'Amnnat Decor',
      email: input.seller?.email?.trim().slice(0, 200) || '',
      phone: input.seller?.phone?.trim().slice(0, 80) || '',
      address: input.seller?.address?.trim().slice(0, 300) || '',
      website: input.seller?.website?.trim().slice(0, 200) || '',
    },
    customer: {
      name: customerName.slice(0, 120),
      email: input.customer?.email?.trim().slice(0, 200) || '',
      phone: input.customer?.phone?.trim().slice(0, 80) || '',
      address: input.customer?.address?.trim().slice(0, 300) || '',
    },
    items,
    taxRate,
    paymentInstructions: input.paymentInstructions?.trim().slice(0, 1000) || '',
    notes: input.notes?.trim().slice(0, 1000) || '',
    subtotalCents,
    taxCents,
    totalCents,
    balanceDueCents: totalCents,
  }
}

export const handler: Handler = async (event) => {
  try {
    connectLambda(event as unknown as Parameters<typeof connectLambda>[0])
    const store = getStore(STORE_NAME)
    const invoiceId = event.queryStringParameters?.id

    if (event.httpMethod === 'GET' && invoiceId) {
      if (!/^[\da-f-]{36}$/i.test(invoiceId)) return respond(400, { error: 'Invalid invoice link.' })
      const invoice = await store.get(`invoice:${invoiceId}`, { type: 'json' }) as InvoiceRecord | null
      if (!invoice) return respond(404, { error: 'Invoice not found.' })
      if (event.queryStringParameters?.format !== 'pdf') return respond(200, invoice)
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `inline; filename="${invoice.invoiceNumber}.pdf"`,
          'Cache-Control': 'no-store',
        },
        body: Buffer.from(buildInvoicePdf(invoice)).toString('base64'),
        isBase64Encoded: true,
      }
    }

    if (!isAdmin(event.headers)) return respond(401, { error: 'Admin authorization required.' })

    if (event.httpMethod === 'GET') {
      const { blobs } = await store.list({ prefix: 'invoice:' })
      const records = await Promise.all(blobs.map(async ({ key }) => store.get(key, { type: 'json' }) as Promise<InvoiceRecord | null>))
      return respond(200, records.filter((invoice): invoice is InvoiceRecord => Boolean(invoice)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    }

    if (event.httpMethod !== 'POST') return respond(405, { error: 'Method not allowed.' })

    const body = JSON.parse(event.body ?? '{}') as { action?: string; invoice?: Partial<InvoiceRecord>; id?: string; status?: InvoiceRecord['status'] }
    if (body.action === 'status') {
      if (!body.id || !body.status || !allowedStatuses.has(body.status)) return respond(400, { error: 'Invalid invoice status update.' })
      const key = `invoice:${body.id}`
      const existing = await store.get(key, { type: 'json' }) as InvoiceRecord | null
      if (!existing) return respond(404, { error: 'Invoice not found.' })
      const balanceDueCents = body.status === 'Paid' ? 0 : existing.totalCents
      const updated = { ...existing, status: body.status, balanceDueCents, updatedAt: new Date().toISOString() }
      await store.setJSON(key, updated)
      return respond(200, updated)
    }

    if (body.action !== 'create' || !body.invoice) return respond(400, { error: 'Invalid invoice request.' })
    const id = crypto.randomUUID()
    const invoice = normalizeInvoice(body.invoice, id)
    if (!invoice) return respond(400, { error: 'Check the customer, dates, tax, and invoice lines.' })
    invoice.invoiceNumber += await claimNumber(store, id)
    await store.setJSON(`invoice:${id}`, invoice)
    return respond(201, invoice)
  } catch (error) {
    console.error('Invoice storage error:', error)
    return respond(500, { error: 'Invoice storage is unavailable. Check Netlify Blobs configuration.' })
  }
}
