export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid' | 'Void'

export interface InvoiceLine {
  description: string
  quantity: number
  rate: number
}

export interface InvoiceRecord {
  id: string
  invoiceNumber: string
  status: InvoiceStatus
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

export type InvoiceDraft = Omit<InvoiceRecord, 'id' | 'invoiceNumber' | 'status' | 'createdAt' | 'updatedAt' | 'subtotalCents' | 'taxCents' | 'totalCents' | 'balanceDueCents'>

const ENDPOINT = '/.netlify/functions/invoices'

export const invoicePdfUrl = (id: string): string => `${ENDPOINT}?id=${encodeURIComponent(id)}&format=pdf`

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || 'Invoice request failed.')
  return data
}

function adminHeaders(password: string): HeadersInit {
  return { 'Content-Type': 'application/json', 'x-admin-password': password }
}

export async function fetchInvoices(password: string): Promise<InvoiceRecord[]> {
  return readResponse(await fetch(ENDPOINT, { headers: adminHeaders(password) }))
}

export async function createInvoice(password: string, invoice: InvoiceDraft): Promise<InvoiceRecord> {
  return readResponse(await fetch(ENDPOINT, {
    method: 'POST',
    headers: adminHeaders(password),
    body: JSON.stringify({ action: 'create', invoice }),
  }))
}

export async function updateInvoiceStatus(password: string, id: string, status: InvoiceStatus): Promise<InvoiceRecord> {
  return readResponse(await fetch(ENDPOINT, {
    method: 'POST',
    headers: adminHeaders(password),
    body: JSON.stringify({ action: 'status', id, status }),
  }))
}

export async function fetchPublicInvoice(id: string): Promise<InvoiceRecord> {
  return readResponse(await fetch(`${ENDPOINT}?id=${encodeURIComponent(id)}`))
}
