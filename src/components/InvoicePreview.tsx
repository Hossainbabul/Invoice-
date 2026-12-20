import {
  DiscountType,
  InvoiceDraft,
  InvoiceStatus,
  PaymentMethodId,
  SenderProfile,
  TemplateId,
} from '../types/invoice';
import {
  computeInvoiceTotals,
  computeLineTotal,
  formatDisplayDate,
  formatMoney,
  hexToSoftTint,
  PAYMENT_METHOD_META,
} from '../utils/invoice';

interface InvoicePreviewProps {
  draft: InvoiceDraft;
  sender: SenderProfile;
  status?: InvoiceStatus;
}

function PaymentSummary({
  draft,
  align = 'left',
}: {
  draft: InvoiceDraft;
  align?: 'left' | 'right';
}) {
  const { payment } = draft;
  const method = payment.selected;
  const meta = PAYMENT_METHOD_META[method];

  const rows: Array<{ label: string; value: string }> = [];

  if (method === PaymentMethodId.BANK) {
    if (payment.bank.bankName) rows.push({ label: 'Bank', value: payment.bank.bankName });
    if (payment.bank.accountName)
      rows.push({ label: 'Account Name', value: payment.bank.accountName });
    if (payment.bank.accountNumber)
      rows.push({ label: 'Account No.', value: payment.bank.accountNumber });
    if (payment.bank.routingOrSwift)
      rows.push({ label: 'Routing / SWIFT', value: payment.bank.routingOrSwift });
  } else if (method === PaymentMethodId.PAYONEER) {
    if (payment.payoneer.email) rows.push({ label: 'Email', value: payment.payoneer.email });
  } else if (method === PaymentMethodId.BKASH) {
    if (payment.bkash.number) rows.push({ label: 'Number', value: payment.bkash.number });
    if (payment.bkash.accountType)
      rows.push({ label: 'Type', value: payment.bkash.accountType });
  } else if (method === PaymentMethodId.PAYPAL) {
    if (payment.paypal.email) rows.push({ label: 'Email', value: payment.paypal.email });
  }

  return (
    <div className={align === 'right' ? 'text-right' : 'text-left'}>
      <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
        Payment Method
      </p>
      <p className="mt-1 text-[13px] font-semibold text-slate-900">{meta.label}</p>
      {rows.length > 0 ? (
        <div className="mt-1 space-y-0.5 text-[12px] text-slate-600">
          {rows.map((row) => (
            <p key={row.label} className="leading-snug break-all">
              <span className="text-slate-400">{row.label}</span>{' '}
              <span className="font-medium text-slate-700">{row.value}</span>
            </p>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-[12px] text-slate-400 italic">
          Add {meta.shortLabel} details in form
        </p>
      )}
    </div>
  );
}

function TotalsBlock({
  draft,
  accentColor,
  variant,
}: {
  draft: InvoiceDraft;
  accentColor: string;
  variant: 'classic' | 'modern' | 'elegant';
}) {
  const { subtotal, discountAmount, taxAmount, total } = computeInvoiceTotals(draft);
  const softTint = hexToSoftTint(accentColor, 0.08);

  const discountLabel =
    draft.discountType === DiscountType.PERCENT
      ? `Discount (${draft.discountValue || 0}%)`
      : 'Discount';

  return (
    <div
      className={`w-full max-w-[260px] text-[12.5px] ${
        variant === 'modern' ? 'rounded-lg p-4' : ''
      }`}
      style={variant === 'modern' ? { backgroundColor: softTint } : undefined}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4 text-slate-600">
          <span>Subtotal</span>
          <span className="font-mono tabular-nums text-slate-800">
            {formatMoney(subtotal, draft.currency)}
          </span>
        </div>

        {discountAmount > 0 && (
          <div className="flex items-center justify-between gap-4 text-slate-600">
            <span>{discountLabel}</span>
            <span className="font-mono tabular-nums text-slate-800">
              -{formatMoney(discountAmount, draft.currency)}
            </span>
          </div>
        )}

        {taxAmount > 0 && (
          <div className="flex items-center justify-between gap-4 text-slate-600">
            <span>Tax ({draft.taxPercent}%)</span>
            <span className="font-mono tabular-nums text-slate-800">
              {formatMoney(taxAmount, draft.currency)}
            </span>
          </div>
        )}
      </div>

      <div
        className={`mt-3 flex items-baseline justify-between gap-4 pt-3 ${
          variant === 'elegant' ? 'border-t-2 border-slate-900' : 'border-t'
        }`}
        style={
          variant === 'elegant'
            ? { borderTopColor: accentColor }
            : { borderTopColor: variant === 'modern' ? `${accentColor}33` : '#e5e7eb' }
        }
      >
        <span
          className="text-[13px] font-bold"
          style={{ color: variant === 'classic' ? accentColor : '#0f172a' }}
        >
          Total ({draft.currency})
        </span>
        <span
          className="font-mono text-[15px] font-semibold tabular-nums"
          style={{ color: variant === 'modern' ? accentColor : '#0f172a' }}
        >
          {formatMoney(total, draft.currency)}
        </span>
      </div>
    </div>
  );
}

export function InvoicePreview({ draft, sender, status }: InvoicePreviewProps) {
  const accent = draft.accentColor || '#1e3a5f';
  const softTint = hexToSoftTint(accent, 0.08);
  const totals = computeInvoiceTotals(draft);
  const hasAnyItemContent = draft.items.some(
    (item) => item.description.trim() !== '' || item.rate > 0
  );

  const senderDisplayName = sender.name.trim() || 'Your Name / Business';
  const clientDisplayName = draft.client.name.trim() || 'Client name';

  const senderAddressLines = sender.address
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const clientAddressLines = draft.client.address
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  /* ----------------------------- ELEGANT TEMPLATE ----------------------------- */
  if (draft.template === TemplateId.ELEGANT) {
    return (
      <article className="invoice-paper relative mx-auto flex min-h-[780px] w-full max-w-[720px] flex-col justify-between bg-white px-9 py-11 text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/5 sm:px-14 sm:py-14">
        <div>
          {status === InvoiceStatus.PAID && (
            <div className="mb-4 text-center">
              <span className="text-[11px] font-semibold tracking-[0.22em] text-emerald-700 uppercase">
                Paid in Full
              </span>
            </div>
          )}

          {/* Centered Serif Header */}
          <header className="text-center">
            {sender.logoDataUrl && (
              <div className="mb-4 flex justify-center">
                <img
                  src={sender.logoDataUrl}
                  alt={senderDisplayName}
                  className="h-14 max-w-[180px] object-contain"
                />
              </div>
            )}
            <h1
              className={`font-serif text-[28px] leading-tight font-semibold tracking-tight ${
                sender.name.trim() ? 'text-slate-900' : 'text-slate-300'
              }`}
              style={sender.name.trim() ? { color: accent } : undefined}
            >
              {senderDisplayName}
            </h1>
            <div className="mt-2 space-y-0.5 text-[12px] text-slate-500">
              {senderAddressLines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
              {sender.email && <p>{sender.email}</p>}
              {sender.phone && <p className="tabular-nums">{sender.phone}</p>}
            </div>

            <div className="mt-7">
              <p
                className="text-[20px] font-semibold tracking-[0.38em] uppercase"
                style={{ color: accent }}
              >
                Invoice
              </p>
              <p className="mt-1.5 font-mono text-[12.5px] font-medium text-slate-700 tabular-nums">
                {draft.invoiceNumber || 'INV-0001'}
              </p>
            </div>
          </header>

          {/* Fine Rule Divider */}
          <div
            className="mt-7 border-t border-b py-[2px]"
            style={{ borderColor: `${accent}55` }}
          />

          {/* Bill To + Dates Split */}
          <section className="mt-7 flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
            <div className="max-w-[56%]">
              <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                Bill To
              </p>
              <p
                className={`mt-1.5 text-[14px] font-semibold ${
                  draft.client.name.trim() ? 'text-slate-900' : 'text-slate-300'
                }`}
              >
                {clientDisplayName}
              </p>
              {draft.client.company && (
                <p className="text-[12.5px] font-medium text-slate-700">
                  {draft.client.company}
                </p>
              )}
              {clientAddressLines.map((line, i) => (
                <p key={i} className="text-[12px] text-slate-500 leading-snug">
                  {line}
                </p>
              ))}
              {draft.client.email && (
                <p className="mt-0.5 text-[12px] text-slate-500">{draft.client.email}</p>
              )}
            </div>

            <div className="min-w-[210px] space-y-1.5 text-[12.5px]">
              <div className="flex items-center justify-between gap-6">
                <span className="text-slate-500">Issue date</span>
                <span className="font-medium text-slate-800 tabular-nums">
                  {formatDisplayDate(draft.issueDate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-6">
                <span className="text-slate-500">Due date</span>
                <span className="font-medium text-slate-800 tabular-nums">
                  {formatDisplayDate(draft.dueDate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-6 pt-1">
                <span className="font-medium text-slate-700">Amount due</span>
                <span
                  className="font-mono text-[13.5px] font-semibold tabular-nums"
                  style={{ color: accent }}
                >
                  {formatMoney(totals.total, draft.currency)}
                </span>
              </div>
            </div>
          </section>

          {/* Line Items Table */}
          <section className="mt-9">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr
                  className="border-t border-b text-[10px] font-semibold tracking-[0.1em] text-slate-500 uppercase"
                  style={{ borderColor: `${accent}66` }}
                >
                  <th className="py-2.5 pr-4">Description</th>
                  <th className="w-[88px] px-2 py-2.5 text-right">Qty / Hrs</th>
                  <th className="w-[106px] px-2 py-2.5 text-right">Rate</th>
                  <th className="w-[116px] py-2.5 pl-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {hasAnyItemContent ? (
                  draft.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 align-top text-slate-800">
                        {item.description.trim() || (
                          <span className="text-slate-300">Untitled item</span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-right align-top font-mono text-[12.5px] text-slate-600 tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="px-2 py-3 text-right align-top font-mono text-[12.5px] text-slate-600 tabular-nums">
                        {formatMoney(item.rate, draft.currency)}
                      </td>
                      <td className="py-3 pl-2 text-right align-top font-mono text-[12.5px] font-medium text-slate-900 tabular-nums">
                        {formatMoney(computeLineTotal(item), draft.currency)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="border-b border-slate-100 text-slate-300">
                    <td className="py-3.5 pr-4 text-[12.5px]">Add a line item</td>
                    <td className="px-2 py-3.5 text-right">—</td>
                    <td className="px-2 py-3.5 text-right">—</td>
                    <td className="py-3.5 pl-2 text-right">—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          {/* Payment + Totals */}
          <section className="mt-9 flex flex-col justify-between gap-8 sm:flex-row sm:items-start">
            <PaymentSummary draft={draft} />
            <TotalsBlock draft={draft} accentColor={accent} variant="elegant" />
          </section>
        </div>

        {/* Notes Footer */}
        {draft.notes.trim() && (
          <footer className="mt-12 border-t border-slate-200 pt-5 text-center">
            <p className="text-[12px] whitespace-pre-line text-slate-500">
              {draft.notes}
            </p>
          </footer>
        )}
      </article>
    );
  }

  /* ----------------------------- MODERN TEMPLATE ------------------------------ */
  if (draft.template === TemplateId.MODERN) {
    return (
      <article className="invoice-paper relative mx-auto flex min-h-[780px] w-full max-w-[720px] flex-col justify-between overflow-hidden bg-white text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/5">
        <div>
          {/* Accent Header Band */}
          <header
            className="px-9 py-9 text-white sm:px-12 sm:py-10"
            style={{ backgroundColor: accent }}
          >
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
              <div className="flex items-start gap-4">
                {sender.logoDataUrl && (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1.5">
                    <img
                      src={sender.logoDataUrl}
                      alt={senderDisplayName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )}
                <div>
                  <h1 className="text-[22px] leading-tight font-bold tracking-tight text-white">
                    {senderDisplayName}
                  </h1>
                  <div className="mt-1.5 space-y-0.5 text-[12px] text-white/80">
                    {senderAddressLines.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                    {sender.email && <p>{sender.email}</p>}
                    {sender.phone && <p className="tabular-nums">{sender.phone}</p>}
                  </div>
                </div>
              </div>

              <div className="sm:text-right">
                <p className="text-[11px] font-semibold tracking-[0.22em] text-white/75 uppercase">
                  Invoice
                </p>
                <p className="mt-1 font-mono text-[18px] font-semibold tracking-tight text-white tabular-nums">
                  {draft.invoiceNumber || 'INV-0001'}
                </p>
                {status === InvoiceStatus.PAID && (
                  <p className="mt-1 text-[11px] font-semibold tracking-[0.16em] text-emerald-200 uppercase">
                    Paid
                  </p>
                )}
              </div>
            </div>
          </header>

          <div className="px-9 py-9 sm:px-12">
            {/* Client & Amount Due Summary */}
            <section className="flex flex-col justify-between gap-6 sm:flex-row sm:items-stretch">
              <div className="flex-1">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                  Billed To
                </p>
                <p
                  className={`mt-1.5 text-[15px] font-semibold ${
                    draft.client.name.trim() ? 'text-slate-900' : 'text-slate-300'
                  }`}
                >
                  {clientDisplayName}
                </p>
                {draft.client.company && (
                  <p className="text-[13px] font-medium text-slate-700">
                    {draft.client.company}
                  </p>
                )}
                {clientAddressLines.map((line, i) => (
                  <p key={i} className="text-[12px] text-slate-500 leading-snug">
                    {line}
                  </p>
                ))}
                {draft.client.email && (
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {draft.client.email}
                  </p>
                )}
              </div>

              <div
                className="flex min-w-[230px] flex-col justify-between rounded-lg px-5 py-4"
                style={{ backgroundColor: softTint }}
              >
                <div className="flex items-center justify-between gap-4 text-[12px]">
                  <span className="text-slate-500">Issued</span>
                  <span className="font-medium text-slate-800 tabular-nums">
                    {formatDisplayDate(draft.issueDate)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-4 text-[12px]">
                  <span className="text-slate-500">Due</span>
                  <span className="font-medium text-slate-800 tabular-nums">
                    {formatDisplayDate(draft.dueDate)}
                  </span>
                </div>
                <div className="mt-3 border-t border-slate-900/10 pt-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                    Amount Due
                  </p>
                  <p
                    className="mt-0.5 font-mono text-[20px] font-semibold tabular-nums"
                    style={{ color: accent }}
                  >
                    {formatMoney(totals.total, draft.currency)}
                  </p>
                </div>
              </div>
            </section>

            {/* Line Items Table */}
            <section className="mt-9">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr
                    className="text-[10px] font-semibold tracking-[0.1em] uppercase"
                    style={{ color: accent }}
                  >
                    <th className="border-b-2 pb-2.5 pr-4" style={{ borderColor: accent }}>
                      Description
                    </th>
                    <th
                      className="w-[88px] border-b-2 px-2 pb-2.5 text-right"
                      style={{ borderColor: accent }}
                    >
                      Qty / Hrs
                    </th>
                    <th
                      className="w-[106px] border-b-2 px-2 pb-2.5 text-right"
                      style={{ borderColor: accent }}
                    >
                      Rate
                    </th>
                    <th
                      className="w-[116px] border-b-2 pb-2.5 pl-2 text-right"
                      style={{ borderColor: accent }}
                    >
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[13px]">
                  {hasAnyItemContent ? (
                    draft.items.map((item, idx) => (
                      <tr
                        key={item.id}
                        className={idx % 2 === 1 ? 'bg-slate-50/75' : 'bg-white'}
                      >
                        <td className="px-2 py-3 pr-4 align-top font-medium text-slate-800 first:pl-0">
                          {item.description.trim() || (
                            <span className="font-normal text-slate-300">
                              Untitled item
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-right align-top font-mono text-[12.5px] text-slate-600 tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="px-2 py-3 text-right align-top font-mono text-[12.5px] text-slate-600 tabular-nums">
                          {formatMoney(item.rate, draft.currency)}
                        </td>
                        <td className="py-3 pr-1 pl-2 text-right align-top font-mono text-[12.5px] font-semibold text-slate-900 tabular-nums">
                          {formatMoney(computeLineTotal(item), draft.currency)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-b border-slate-100 text-slate-300">
                      <td className="py-3.5 pr-4 text-[12.5px]">Add a line item</td>
                      <td className="px-2 py-3.5 text-right">—</td>
                      <td className="px-2 py-3.5 text-right">—</td>
                      <td className="py-3.5 pl-2 text-right">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>

            {/* Bottom Split */}
            <section className="mt-9 flex flex-col justify-between gap-8 sm:flex-row sm:items-start">
              <PaymentSummary draft={draft} />
              <TotalsBlock draft={draft} accentColor={accent} variant="modern" />
            </section>
          </div>
        </div>

        {/* Footer */}
        {draft.notes.trim() && (
          <footer
            className="border-t px-9 py-5 sm:px-12"
            style={{ borderColor: `${accent}22`, backgroundColor: '#fafafa' }}
          >
            <p className="text-[12px] whitespace-pre-line text-slate-600">
              {draft.notes}
            </p>
          </footer>
        )}
      </article>
    );
  }

  /* ----------------------------- CLASSIC TEMPLATE ----------------------------- */
  return (
    <article className="invoice-paper relative mx-auto flex min-h-[780px] w-full max-w-[720px] flex-col justify-between bg-white px-9 py-11 text-slate-900 shadow-[0_12px_40px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/5 sm:px-12 sm:py-12">
      <div>
        {/* Classic Top Row */}
        <header
          className="flex flex-col justify-between gap-6 border-b-2 pb-7 sm:flex-row sm:items-start"
          style={{ borderColor: accent }}
        >
          <div className="flex items-start gap-4">
            {sender.logoDataUrl && (
              <img
                src={sender.logoDataUrl}
                alt={senderDisplayName}
                className="h-14 max-w-[120px] object-contain"
              />
            )}
            <div>
              <h1
                className={`text-[21px] leading-tight font-bold tracking-tight ${
                  sender.name.trim() ? 'text-slate-900' : 'text-slate-300'
                }`}
              >
                {senderDisplayName}
              </h1>
              <div className="mt-1.5 space-y-0.5 text-[12px] text-slate-500">
                {senderAddressLines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
                {sender.email && <p>{sender.email}</p>}
                {sender.phone && <p className="tabular-nums">{sender.phone}</p>}
              </div>
            </div>
          </div>

          <div className="sm:text-right">
            <p
              className="text-[28px] leading-none font-bold tracking-tight uppercase"
              style={{ color: accent }}
            >
              Invoice
            </p>
            <p className="mt-2 font-mono text-[13px] font-medium text-slate-700 tabular-nums">
              {draft.invoiceNumber || 'INV-0001'}
            </p>
            {status === InvoiceStatus.PAID && (
              <p className="mt-1 text-[11px] font-semibold tracking-[0.14em] text-emerald-700 uppercase">
                Paid
              </p>
            )}
          </div>
        </header>

        {/* Bill To & Dates */}
        <section className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <p
              className="text-[10px] font-semibold tracking-[0.12em] uppercase"
              style={{ color: accent }}
            >
              Bill To
            </p>
            <p
              className={`mt-1.5 text-[14.5px] font-semibold ${
                draft.client.name.trim() ? 'text-slate-900' : 'text-slate-300'
              }`}
            >
              {clientDisplayName}
            </p>
            {draft.client.company && (
              <p className="text-[12.5px] font-medium text-slate-700">
                {draft.client.company}
              </p>
            )}
            {clientAddressLines.map((line, i) => (
              <p key={i} className="text-[12px] text-slate-500 leading-snug">
                {line}
              </p>
            ))}
            {draft.client.email && (
              <p className="mt-0.5 text-[12px] text-slate-500">{draft.client.email}</p>
            )}
          </div>

          <div className="space-y-1.5 text-[12.5px] sm:ml-auto sm:min-w-[220px]">
            <div className="flex items-center justify-between gap-6 border-b border-slate-100 pb-1.5">
              <span className="text-slate-500">Issue Date</span>
              <span className="font-medium text-slate-800 tabular-nums">
                {formatDisplayDate(draft.issueDate)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-6 border-b border-slate-100 pb-1.5">
              <span className="text-slate-500">Due Date</span>
              <span className="font-medium text-slate-800 tabular-nums">
                {formatDisplayDate(draft.dueDate)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-6 pt-0.5">
              <span className="font-semibold text-slate-700">Balance Due</span>
              <span
                className="font-mono text-[13.5px] font-semibold tabular-nums"
                style={{ color: accent }}
              >
                {formatMoney(totals.total, draft.currency)}
              </span>
            </div>
          </div>
        </section>

        {/* Line Items Table */}
        <section className="mt-9">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr
                className="text-[10.5px] font-semibold tracking-[0.08em] text-white uppercase"
                style={{ backgroundColor: accent }}
              >
                <th className="py-2.5 pr-4 pl-3.5">Description</th>
                <th className="w-[88px] px-2 py-2.5 text-right">Qty / Hrs</th>
                <th className="w-[106px] px-2 py-2.5 text-right">Rate</th>
                <th className="w-[116px] py-2.5 pr-3.5 pl-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 border-b border-slate-200 text-[13px]">
              {hasAnyItemContent ? (
                draft.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-4 pl-3.5 align-top text-slate-800">
                      {item.description.trim() || (
                        <span className="text-slate-300">Untitled item</span>
                      )}
                    </td>
                    <td className="px-2 py-3 text-right align-top font-mono text-[12.5px] text-slate-600 tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="px-2 py-3 text-right align-top font-mono text-[12.5px] text-slate-600 tabular-nums">
                      {formatMoney(item.rate, draft.currency)}
                    </td>
                    <td className="py-3 pr-3.5 pl-2 text-right align-top font-mono text-[12.5px] font-medium text-slate-900 tabular-nums">
                      {formatMoney(computeLineTotal(item), draft.currency)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="text-slate-300">
                  <td className="py-3.5 pr-4 pl-3.5 text-[12.5px]">Add a line item</td>
                  <td className="px-2 py-3.5 text-right">—</td>
                  <td className="px-2 py-3.5 text-right">—</td>
                  <td className="py-3.5 pr-3.5 pl-2 text-right">—</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Bottom Payment & Totals */}
        <section className="mt-9 flex flex-col justify-between gap-8 sm:flex-row sm:items-start">
          <PaymentSummary draft={draft} />
          <TotalsBlock draft={draft} accentColor={accent} variant="classic" />
        </section>
      </div>

      {/* Footer Note */}
      {draft.notes.trim() && (
        <footer className="mt-12 border-t border-slate-200 pt-5">
          <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
            Notes
          </p>
          <p className="mt-1 text-[12px] whitespace-pre-line text-slate-600">
            {draft.notes}
          </p>
        </footer>
      )}
    </article>
  );
}
