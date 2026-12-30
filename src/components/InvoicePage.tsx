import React, { useEffect, useState } from 'react'
import { fetchPublicInvoice, invoicePdfUrl, type InvoiceRecord } from '../lib/invoices'

const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`
const displayDate = (date: string): string =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

const card = 'bg-white rounded-[14px] shadow-md px-7 py-6 mob:px-5'

export default function InvoicePage(): React.ReactElement {
  const id = new URLSearchParams(window.location.search).get('id') ?? ''
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) { setError('This invoice link is incomplete.'); return }
    fetchPublicInvoice(id).then(setInvoice).catch((err: Error) => setError(err.message))
  }, [id])

  if (error) return (
    <main className="min-h-screen bg-[#dcdcdc] flex items-center justify-center p-5">
      <section className={`${card} w-full max-w-[500px] text-center`}>
        <img src="/logo.png" alt="Amnnat Decor" className="w-16 h-16 object-contain mx-auto mb-4" />
        <h1 className="text-[20px] font-bold text-text-dark">Invoice unavailable</h1>
        <p className="text-[14px] text-text-muted mt-2">{error}</p>
      </section>
    </main>
  )

  if (!invoice) return <main className="min-h-screen bg-[#dcdcdc] flex items-center justify-center text-[14px] text-text-muted">Loading invoice…</main>

  const badge = invoice.status === 'Paid' ? 'PAID' : invoice.status === 'Void' ? 'VOID' : ''
  const row = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-4 py-1.5 ${strong ? 'font-bold' : ''}`}><span>{label}</span><span>{value}</span></div>
  )

  return (
    <main className="min-h-screen bg-[#dcdcdc] px-4 py-6 text-[#262626]">
      <div className="max-w-[560px] mx-auto flex flex-col gap-4">
        <section className={card}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[40px] font-bold leading-tight">{money(invoice.balanceDueCents)}</p>
              <p className="text-[14px] text-[#777] mt-1">Due: {displayDate(invoice.dueDate)}</p>
              <p className="text-[14px] text-[#777] mt-1">{displayDate(invoice.invoiceDate)}</p>
              {badge && <span className="inline-block mt-2 rounded-full bg-[#f5f0e8] px-3 py-1 text-[12px] font-bold text-[#775823]">{badge}</span>}
            </div>
            <img src="/logo.png" alt="Amnnat Decor logo" className="w-[84px] h-[84px] object-contain rounded-[10px] border border-[#ddd]" />
          </div>
          <div className="flex gap-8 mt-6 text-[15px]">
            <span className="text-[#777]">From</span>
            <div className="min-w-0">
              <p>{invoice.seller.name}</p>
              {invoice.seller.email && <p className="text-[#777] break-all">{invoice.seller.email}</p>}
              {invoice.seller.phone && <p className="text-[#777]">{invoice.seller.phone}</p>}
            </div>
          </div>
          <a href={invoicePdfUrl(invoice.id)} className="block text-center mt-6 py-4 rounded-[12px] border-2 border-[#262626] text-[18px] font-semibold text-[#262626] no-underline">Download PDF</a>
        </section>

        {(invoice.paymentInstructions || invoice.notes) && (
          <section className={card}>
            {invoice.paymentInstructions && <><h2 className="text-[15px] font-bold">Payment Instructions</h2><p className="text-[15px] text-[#777] whitespace-pre-line mt-1">{invoice.paymentInstructions}</p></>}
            {invoice.notes && <><h2 className="text-[15px] font-bold mt-4">Notes</h2><p className="text-[15px] text-[#777] whitespace-pre-line mt-1">{invoice.notes}</p></>}
          </section>
        )}

        <section className={`${card} text-[15px]`}>
          <h2 className="text-[22px] font-bold mb-4">{invoice.invoiceNumber}</h2>
          <p className="text-[13px] text-[#777] mb-3">Billed to {invoice.customer.name}</p>
          {invoice.items.map((item, index) => (
            <div key={index} className="flex justify-between gap-4 mb-3">
              <div><p>{item.description}</p><p className="text-[#777]">{item.quantity} x ${item.rate.toFixed(2)}</p></div>
              <span>{money(Math.round(item.quantity * item.rate * 100))}</span>
            </div>
          ))}
          <div className="border-t border-[#ddd] pt-3">
            {invoice.taxCents > 0 && <>
              {row('Subtotal', money(invoice.subtotalCents))}
              {row(`Tax (${invoice.taxRate}%)`, money(invoice.taxCents))}
            </>}
            {row('Total', money(invoice.totalCents), true)}
          </div>
          <div className="border-t-4 border-double border-[#ddd] mt-3 pt-3 text-[18px]">{row('Balance Due', money(invoice.balanceDueCents), true)}</div>
        </section>
      </div>
    </main>
  )
}
