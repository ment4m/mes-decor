import React, { useEffect, useState } from 'react'
import { createInvoice, fetchInvoices, updateInvoiceStatus, type InvoiceDraft, type InvoiceLine, type InvoiceRecord, type InvoiceStatus } from '../lib/invoices'
import type { ExperienceItem } from './Experience'

export interface InvoicePrefill { name: string; phone: string; description: string }

// Business details and payment terms are remembered on this device after each save.
const SAVED_KEY = 'amnnat-invoice-defaults'
const defaults = ((): { seller?: Partial<InvoiceRecord['seller']>; paymentInstructions?: string } => {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '{}') } catch { return {} }
})
const DEFAULT_PAYMENT = 'Balance payment on drop-off if we are dropping off, or on pickup if you are picking up.\n\nSetup & takedown: not included; available upon request for an extra charge.'

const today = (): string => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const dueIn14Days = (): string => {
  const date = new Date()
  date.setDate(date.getDate() + 14)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`
const inputClass = 'w-full min-w-0 border border-border-col rounded-[9px] px-3 py-2.5 text-[13px] text-text-dark outline-none focus:border-gold bg-white'
const labelClass = 'block text-[11px] font-bold text-text-muted uppercase tracking-wider mb-1'

function totals(items: InvoiceLine[], taxRate: string) {
  const subtotalCents = items.reduce((sum, item) => sum + Math.round((Number(item.quantity) || 0) * (Number(item.rate) || 0) * 100), 0)
  const taxCents = Math.round(subtotalCents * (Number(taxRate) || 0) / 100)
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents }
}

function invoiceUrl(invoice: InvoiceRecord): string {
  return `${window.location.origin}/invoice?id=${encodeURIComponent(invoice.id)}`
}

// Extra charges offered in the item list; the price is typed in per invoice.
const COMMON_CHARGES = ['Delivery', 'Setup']

// No sales tax for now. To charge it again, set the percentage here.
const TAX_RATE = 0

type FormLine = InvoiceLine & { custom?: boolean }

interface Props { adminPassword: string; prefill: InvoicePrefill | null; catalog: ExperienceItem[] }

export default function InvoiceManager({ adminPassword, prefill, catalog }: Props): React.ReactElement {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [seller, setSeller] = useState(() => ({ name: 'Amnnat Decor', email: 'helloamnnat@gmail.com', phone: '(972) 375-5225', address: '525 N Avenue, Plano, TX 75074', website: window.location.origin, ...Object.fromEntries(Object.entries(defaults().seller ?? {}).filter(([, value]) => value)) }))
  const [customer, setCustomer] = useState({ name: prefill?.name ?? '', email: '', phone: prefill?.phone ?? '', address: '' })
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [dueDate, setDueDate] = useState(dueIn14Days())
  const [items, setItems] = useState<FormLine[]>([{ description: prefill?.description ?? '', quantity: 1, rate: 0, custom: Boolean(prefill?.description) }])
  const [paymentInstructions, setPaymentInstructions] = useState<string>(() => defaults().paymentInstructions ?? DEFAULT_PAYMENT)
  const [notes, setNotes] = useState('')
  const amounts = totals(items, String(TAX_RATE))

  const refresh = async (): Promise<void> => {
    setLoading(true)
    setError('')
    try {
      setInvoices(await fetchInvoices(adminPassword))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [adminPassword])

  const changeLine = (index: number, patch: Partial<FormLine>): void => {
    setItems((current) => current.map((line, i) => i === index ? { ...line, ...patch } : line))
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    setError('')
    setSavedNotice('')
    try {
      const draft: InvoiceDraft = {
        seller,
        customer,
        invoiceDate,
        dueDate,
        items: items.map((item) => ({ ...item, quantity: Number(item.quantity), rate: Number(item.rate) })),
        taxRate: TAX_RATE,
        paymentInstructions,
        notes,
      }
      const invoice = await createInvoice(adminPassword, draft)
      setInvoices((current) => [invoice, ...current])
      localStorage.setItem(SAVED_KEY, JSON.stringify({ seller, paymentInstructions }))
      setSavedNotice(`${invoice.invoiceNumber} saved. Send it from the list below.`)
      setCustomer({ name: '', email: '', phone: '', address: '' })
      setItems([{ description: '', quantity: 1, rate: 0 }])
      setNotes('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const setStatus = async (invoice: InvoiceRecord, status: InvoiceStatus): Promise<void> => {
    setError('')
    try {
      const updated = await updateInvoiceStatus(adminPassword, invoice.id, status)
      setInvoices((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const copyLink = async (invoice: InvoiceRecord): Promise<void> => {
    await navigator.clipboard.writeText(invoiceUrl(invoice))
    setCopiedId(invoice.id)
    window.setTimeout(() => setCopiedId(null), 1800)
  }

  const shareWhatsApp = async (invoice: InvoiceRecord): Promise<void> => {
    const link = invoiceUrl(invoice)
    const popup = window.open('', '_blank')
    try {
      if (invoice.status === 'Draft') await setStatus(invoice, 'Sent')
      if (popup) popup.location.href = `https://wa.me/${invoice.customer.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '1$1')}?text=${encodeURIComponent(`Hi ${invoice.customer.name}, your invoice ${invoice.invoiceNumber} from Amnnat Decor is ready: ${link}`)}`
    } catch {
      popup?.close()
    }
  }

  const emailHref = (invoice: InvoiceRecord): string => `mailto:${encodeURIComponent(invoice.customer.email)}?subject=${encodeURIComponent(`Invoice ${invoice.invoiceNumber} from Amnnat Decor`)}&body=${encodeURIComponent(`Hi ${invoice.customer.name},\n\nYour invoice is ready to view or download here:\n${invoiceUrl(invoice)}\n\nThank you,\nAmnnat Decor`)}`

  const field = (label: string, value: string, onChange: (value: string) => void, placeholder = '', type = 'text'): React.ReactElement => (
    <label className="min-w-0">
      <span className={labelClass}>{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputClass} />
    </label>
  )

  return (
    <div className="flex flex-col gap-6">
      <section className="bg-white border border-border-col rounded-[12px] p-4 mob:p-3">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[16px] font-bold text-text-dark">New Invoice</h2>
            <p className="text-[12px] text-text-muted mt-1">Fill in the customer and items, save, then send the link.</p>
          </div>
          <img src="/logo.png" alt="Amnnat Decor" className="w-11 h-11 object-contain rounded-full border border-border-col" />
        </div>

        <div className="grid grid-cols-2 mob:grid-cols-1 gap-3">
          {field('Business name', seller.name, (name) => setSeller((s) => ({ ...s, name })), 'Amnnat Decor')}
          {field('Business email', seller.email, (email) => setSeller((s) => ({ ...s, email })), 'you@example.com', 'email')}
          {field('Business phone', seller.phone, (phone) => setSeller((s) => ({ ...s, phone })), '(555) 555-5555', 'tel')}
          {field('Business address', seller.address, (address) => setSeller((s) => ({ ...s, address })), 'Street, city, state ZIP')}
          {field('Customer name *', customer.name, (name) => setCustomer((c) => ({ ...c, name })), 'Customer name')}
          {field('Customer email', customer.email, (email) => setCustomer((c) => ({ ...c, email })), 'customer@example.com', 'email')}
          {field('Customer phone', customer.phone, (phone) => setCustomer((c) => ({ ...c, phone })), '(555) 555-5555', 'tel')}
          {field('Customer address', customer.address, (address) => setCustomer((c) => ({ ...c, address })), 'Street, city, state ZIP')}
          {field('Invoice date', invoiceDate, setInvoiceDate, '', 'date')}
          {field('Due date', dueDate, setDueDate, '', 'date')}
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h3 className="text-[13px] font-bold text-text-dark">Line items</h3>
            <button type="button" onClick={() => setItems((current) => [...current, { description: '', quantity: 1, rate: 0 }])} className="px-3 py-2 bg-cream text-text-dark text-[12px] font-semibold rounded-[8px] border border-border-col cursor-pointer hover:border-gold">+ Add line</button>
          </div>
          <div className="flex flex-col gap-2">
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-[minmax(0,1fr)_76px_110px_32px] mob:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_28px] gap-2 items-end">
                <div className="min-w-0 mob:col-span-3 flex flex-col gap-1.5">
                  <span className={`${labelClass} mb-0`}>Item</span>
                  <select
                    aria-label={`Item ${index + 1}`}
                    value={item.custom ? 'custom' : COMMON_CHARGES.includes(item.description) ? item.description : catalog.find((c) => c.name === item.description)?.key ?? ''}
                    onChange={(e) => {
                      const match = catalog.find((c) => c.key === e.target.value)
                      if (COMMON_CHARGES.includes(e.target.value)) {
                        changeLine(index, { description: e.target.value, rate: 0, quantity: 1, custom: false })
                        return
                      }
                      changeLine(index, match
                        ? { description: match.name, rate: match.fullPrice, quantity: match.minQty ?? 1, custom: false }
                        : { description: '', rate: 0, quantity: 1, custom: true })
                    }}
                    className={inputClass}
                  >
                    <option value="" disabled>Choose an item…</option>
                    {catalog.map((c) => <option key={c.key} value={c.key}>{c.name} (${c.fullPrice}/{c.unit})</option>)}
                    <optgroup label="Common charges">
                      {COMMON_CHARGES.map((name) => <option key={name} value={name}>{name}</option>)}
                    </optgroup>
                    <option value="custom">Custom item…</option>
                  </select>
                  {item.custom && <input aria-label={`Custom item ${index + 1}`} value={item.description} onChange={(e) => changeLine(index, { description: e.target.value })} placeholder="Describe the item or service" className={inputClass} />}
                </div>
                <label><span className={labelClass}>Qty</span><input type="number" min="0.01" step="0.01" value={item.quantity} onChange={(e) => changeLine(index, { quantity: Number(e.target.value) })} className={inputClass} /></label>
                <label><span className={labelClass}>Rate ($)</span><input type="number" min="0" step="0.01" value={item.rate} onChange={(e) => changeLine(index, { rate: Number(e.target.value) })} className={inputClass} /></label>
                <button type="button" disabled={items.length === 1} aria-label="Remove line" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} className="h-[38px] w-8 border border-border-col rounded-[8px] bg-white text-text-muted cursor-pointer disabled:opacity-30">×</button>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <label className="min-w-0"><span className={labelClass}>Payment instructions</span><textarea value={paymentInstructions} onChange={(e) => setPaymentInstructions(e.target.value)} rows={4} className={`${inputClass} resize-y`} /></label>
        </div>
        <label className="block mt-3"><span className={labelClass}>Notes</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Optional note for the customer" className={`${inputClass} resize-y`} /></label>

        <div className="mt-4 ml-auto max-w-[330px] bg-cream rounded-[10px] p-3 flex flex-col gap-1.5 text-[13px]">
          <div className="flex justify-between font-bold"><span>Total due</span><span>${(amounts.totalCents / 100).toFixed(2)}</span></div>
        </div>

        {error && <p role="alert" className="text-[12px] text-red-600 mt-3">{error}</p>}
        {savedNotice && <p role="status" className="text-[12px] text-green-700 mt-3">{savedNotice}</p>}
        <button type="button" disabled={saving || !customer.name.trim() || items.some((item) => !item.description.trim()) || amounts.totalCents <= 0} onClick={() => void save()} className="mt-4 px-4 py-2.5 bg-gold text-white text-[13px] font-semibold rounded-[9px] border-none cursor-pointer hover:bg-gold-dark disabled:opacity-50">
          {saving ? 'Saving invoice…' : 'Save Invoice'}
        </button>
      </section>

      <section>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div><h2 className="text-[16px] font-bold text-text-dark">Invoice history</h2><p className="text-[12px] text-text-muted mt-1">{money(invoices.filter((i) => i.status === 'Sent').reduce((s, i) => s + i.balanceDueCents, 0))} awaiting payment · {money(invoices.filter((i) => i.status === 'Paid').reduce((s, i) => s + i.totalCents, 0))} paid</p></div>
          <button type="button" onClick={() => void refresh()} disabled={loading} className="px-3 py-2 bg-dark text-white text-[12px] font-semibold rounded-[8px] border-none cursor-pointer disabled:opacity-50">Refresh</button>
        </div>
        {loading ? <p className="text-[13px] text-text-muted py-6">Loading invoices…</p> : invoices.length === 0 ? <div className="bg-white border border-border-col rounded-[10px] px-4 py-7 text-center text-[13px] text-text-muted">No invoices saved yet.</div> : (
          <div className="flex flex-col gap-2">
            {invoices.map((invoice) => (
              <article key={invoice.id} className="bg-white border border-border-col rounded-[10px] p-3 grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center">
                <a href={`/invoice?id=${encodeURIComponent(invoice.id)}`} target="_blank" rel="noreferrer" className="min-w-0 no-underline">
                  <div className="flex items-center gap-2"><strong className="text-[13px] text-text-dark">{invoice.invoiceNumber}</strong><span className="text-[10px] font-semibold px-2 py-1 bg-cream rounded-full text-text-muted">{invoice.status}</span></div>
                  <p className="text-[12px] text-text-dark truncate mt-1">{invoice.customer.name}</p>
                  <p className="text-[11px] text-text-muted mt-1">Due {invoice.dueDate} · {money(invoice.balanceDueCents)}</p>
                </a>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <select aria-label={`Invoice status ${invoice.invoiceNumber}`} value={invoice.status} onChange={(e) => void setStatus(invoice, e.target.value as InvoiceStatus)} className="border border-border-col rounded-[8px] px-2 py-2 text-[11px] bg-white text-text-dark">
                    {(['Draft', 'Sent', 'Paid', 'Void'] as const).map((status) => <option key={status}>{status}</option>)}
                  </select>
                  <button type="button" onClick={() => void copyLink(invoice)} className="px-3 py-2 border border-border-col rounded-[8px] bg-white text-[11px] font-semibold text-text-dark cursor-pointer hover:border-gold">{copiedId === invoice.id ? 'Copied' : 'Copy link'}</button>
                  {invoice.customer.phone && <button type="button" onClick={() => void shareWhatsApp(invoice)} className="px-3 py-2 rounded-[8px] bg-[#25D366] border-none text-white text-[11px] font-semibold cursor-pointer">WhatsApp</button>}
                  {invoice.customer.email && <a href={emailHref(invoice)} onClick={() => { if (invoice.status === 'Draft') void setStatus(invoice, 'Sent') }} className="px-3 py-2 rounded-[8px] bg-dark text-white text-[11px] font-semibold no-underline">Email</a>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
