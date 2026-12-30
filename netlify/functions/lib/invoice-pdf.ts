import { jsPDF } from 'jspdf'
import { LOGO } from './invoice-logo'
import type { InvoiceRecord } from '../../../src/lib/invoices'

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`
const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })

export function buildInvoicePdf(inv: InvoiceRecord): ArrayBuffer {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const L = 54, R = 558
  let y = 54

  const text = (s: string, x: number, at: number, size = 10, bold = false, gray = 30, align: 'left' | 'right' = 'left') => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(gray)
    doc.text(s, x, at, { align })
  }
  const rule = (at: number, x = L, width = 0.8, gray = 215) => {
    doc.setDrawColor(gray).setLineWidth(width)
    doc.line(x, at, R, at)
  }
  const room = (needed: number) => {
    if (y + needed > 740) { doc.addPage(); y = 64 }
  }

  doc.addImage(LOGO, 'JPEG', L, y, 86, 86)
  text(inv.seller.name, L + 102, y + 76, 20, true)
  doc.setDrawColor(150).roundedRect(R - 108, y, 108, 20, 10, 10)
  text(inv.invoiceNumber, R - 54 - doc.getStringUnitWidth(inv.invoiceNumber) * 4.5, y + 13.5, 9, true, 100)
  y += 120

  text('From', L, y, 9, false, 120)
  y += 17
  text(inv.seller.name, L, y, 12, true)
  const contact = [inv.seller.address, inv.seller.website, [inv.seller.email, inv.seller.phone].filter(Boolean).join('  ·  ')]
  for (const line of contact.filter(Boolean)) { y += 15; text(line, L, y, 10, false, 110) }

  y += 30
  text('Billed to', L, y, 9, false, 120)
  y += 17
  text(inv.customer.name, L, y, 12, true)
  for (const line of [inv.customer.address, inv.customer.email, inv.customer.phone].filter(Boolean)) { y += 15; text(line, L, y, 10, false, 110) }

  y += 22
  doc.setDrawColor(225).roundedRect(L, y, R - L, 70, 8, 8)
  text(`Due ${longDate(inv.dueDate)}`, L + 16, y + 24, 11, false, 100)
  text(money(inv.balanceDueCents), L + 16, y + 54, 26, true)
  text('Invoice Date', R - 16, y + 22, 9, false, 120, 'right')
  text(longDate(inv.invoiceDate), R - 16, y + 42, 11, true, 30, 'right')
  y += 92

  rule(y, L, 1.2, 160)
  text('Item', L, y + 15, 9, true, 110)
  text('Unit Cost', 390, y + 15, 9, true, 110, 'right')
  text('Quantity', 470, y + 15, 9, true, 110, 'right')
  text('Total', R, y + 15, 9, true, 110, 'right')
  y += 23
  rule(y, L, 1.2, 160)

  for (const item of inv.items) {
    const lines: string[] = doc.setFontSize(10).splitTextToSize(item.description, 250)
    room(lines.length * 14 + 16)
    y += 18
    lines.forEach((line, i) => text(line, L, y + i * 14))
    text(`$${item.rate.toFixed(2)}`, 390, y, 10, false, 30, 'right')
    text(String(item.quantity), 470, y, 10, false, 30, 'right')
    text(money(Math.round(item.rate * item.quantity * 100)), R, y, 10, false, 30, 'right')
    y += (lines.length - 1) * 14 + 10
    rule(y)
  }

  room(120)
  y += 24
  const top = y
  const total = (label: string, value: string, strong = false) => {
    text(label, 370, y, 11, strong, strong ? 20 : 100)
    text(value, R, y, 11, strong, 30, 'right')
    y += 20
  }
  if (inv.taxCents > 0) {
    total('Subtotal', money(inv.subtotalCents))
    total(`Tax (${inv.taxRate}%)`, money(inv.taxCents))
  }
  total('Total', money(inv.totalCents))
  if (inv.totalCents > inv.balanceDueCents) total('Paid', `-${money(inv.totalCents - inv.balanceDueCents)}`)
  rule(y - 8, 370, 2, 170)
  y += 10
  total('Balance Due', money(inv.balanceDueCents), true)
  const bottom = y

  y = top
  const block = (title: string, body: string) => {
    if (!body) return
    room(30)
    text(title, L, y, 10, true, 90)
    y += 15
    for (const line of doc.setFontSize(9).splitTextToSize(body, 280) as string[]) {
      room(12)
      text(line, L, y, 9, false, 115)
      y += 12
    }
    y += 12
  }
  block('Payment Instructions', inv.paymentInstructions)
  block('Notes', inv.notes)
  y = Math.max(y, bottom)

  return doc.output('arraybuffer')
}
