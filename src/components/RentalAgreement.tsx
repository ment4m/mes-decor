import React from 'react'

// Change this date whenever the wording below changes. It is saved with each payment.
export const AGREEMENT_VERSION = '2026-12-29'

const TERMS: [string, React.ReactNode][] = [
  ['Deposit and balance', 'A 50% deposit holds your date. The rest is due at pickup or delivery, before items are released.'],
  ['Cancellations', <>
    <span className="block">4 or more days before your event: we keep 20% of your order total and refund the rest of what you paid.</span>
    <span className="block">Less than 4 days before your event: we do not refund any payment.</span>
  </>],
  ['Rental period', '48 hours. Extensions need our approval in advance and cost 50% of the rental price for each extra 24 hours.'],
  ['Delivery and setup', 'Delivery and setup cost extra. Without setup, we drop items at the ground-floor entrance. Tell us ahead about stairs or elevators.'],
  ['Your responsibility', 'Check items when you receive them and report problems before your event. You are responsible for loss, damage and weather exposure until the items are returned.'],
  ['Returns', 'Return items clean, dry and stacked. Cleaning fees may apply, and lost or ruined items are charged at replacement cost.'],
]

export default function RentalAgreement({ agreed, onChange }: { agreed: boolean; onChange: (agreed: boolean) => void }): React.ReactElement {
  return (
    <div className="bg-white border border-border-col rounded-[12px] px-4 py-3">
      <details className="group">
        <summary className="flex items-center justify-between gap-3 cursor-pointer list-none text-[13px] font-bold text-text-dark">
          <span>Read the Rental Agreement</span>
          <span aria-hidden="true" className="text-gold transition-transform group-open:rotate-180">▼</span>
        </summary>
        <ol className="list-decimal pl-[18px] mt-3 text-[12px] text-text-muted leading-relaxed">
          {TERMS.map(([title, body]) => <li key={title} className="mb-1.5"><b className="text-text-dark">{title}:</b> {body}</li>)}
        </ol>
      </details>
      <label className="flex items-start gap-2.5 mt-3 pt-3 border-t border-border-col text-[13px] text-text-dark cursor-pointer">
        <input type="checkbox" checked={agreed} onChange={(e) => onChange(e.target.checked)} className="w-[18px] h-[18px] flex-none accent-[#a08652] cursor-pointer" />
        <span>I have read and agree to the Rental Agreement.</span>
      </label>
      {!agreed && <p className="text-[11px] text-text-muted mt-1.5">Tick the box to continue to payment.</p>}
    </div>
  )
}
