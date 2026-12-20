import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Plus,
  Trash2,
  Upload,
  BookmarkPlus,
  X,
} from 'lucide-react';
import {
  ClientRecord,
  Currency,
  DiscountType,
  InvoiceDraft,
  PaymentMethodId,
  SenderProfile,
} from '../types/invoice';
import {
  computeInvoiceTotals,
  computeLineTotal,
  createEmptyLineItem,
  CURRENCY_META,
  formatMoney,
  MAX_LOGO_BYTES,
  PAYMENT_METHOD_META,
} from '../utils/invoice';

interface InvoiceFormProps {
  sender: SenderProfile;
  draft: InvoiceDraft;
  clients: ClientRecord[];
  onSenderChange: (next: SenderProfile) => void;
  onDraftChange: (next: InvoiceDraft) => void;
  onSaveClient: () => void;
  onLogoError: (message: string) => void;
}

type SectionKey =
  | 'sender'
  | 'client'
  | 'details'
  | 'items'
  | 'payment'
  | 'notes';

const inputBase =
  'w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/5';

const labelBase = 'mb-1 block text-xs font-medium text-slate-600';

interface AccordionCardProps {
  number: string;
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function AccordionCard({
  number,
  title,
  subtitle,
  open,
  onToggle,
  children,
}: AccordionCardProps) {
  return (
    <section className="rounded-xl border border-slate-200/90 bg-white">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/60"
        aria-expanded={open}
      >
        <div className="flex min-w-0 items-baseline gap-2.5">
          <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
            {number}
          </span>
          <h2 className="truncate text-[14px] font-semibold text-slate-900">
            {title}
          </h2>
          {subtitle && (
            <span className="hidden truncate text-xs text-slate-400 sm:inline">
              {subtitle}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <div className="accordion-content" data-open={open}>
        <div className="accordion-inner">
          <div className="border-t border-slate-100 px-4 pt-4 pb-4 space-y-3.5">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

export function InvoiceForm({
  sender,
  draft,
  clients,
  onSenderChange,
  onDraftChange,
  onSaveClient,
  onLogoError,
}: InvoiceFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    sender: true,
    client: true,
    details: true,
    items: true,
    payment: true,
    notes: false,
  });

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onLogoError('Please upload a valid image file (PNG, JPG, WebP, or SVG).');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      onLogoError('Logo image must be 500 KB or smaller to save safely in your browser.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSenderChange({ ...sender, logoDataUrl: reader.result });
      }
    };
    reader.onerror = () => {
      onLogoError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSelectSavedClient = (clientId: string) => {
    if (!clientId) return;
    const found = clients.find((c) => c.id === clientId);
    if (!found) return;
    onDraftChange({
      ...draft,
      client: {
        name: found.name,
        company: found.company,
        address: found.address,
        email: found.email,
      },
    });
  };

  const updateItem = (
    id: string,
    patch: Partial<{ description: string; quantity: number; rate: number }>
  ) => {
    onDraftChange({
      ...draft,
      items: draft.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const addItem = () => {
    onDraftChange({
      ...draft,
      items: [...draft.items, createEmptyLineItem()],
    });
  };

  const removeItem = (id: string) => {
    if (draft.items.length <= 1) {
      onDraftChange({
        ...draft,
        items: [createEmptyLineItem()],
      });
      return;
    }
    onDraftChange({
      ...draft,
      items: draft.items.filter((item) => item.id !== id),
    });
  };

  const totals = computeInvoiceTotals(draft);
  const selectedMethod = draft.payment.selected;

  return (
    <div className="space-y-3 pb-10">
      {/* 01 My Details */}
      <AccordionCard
        number="01"
        title="My Details"
        subtitle="saved once, reused every time"
        open={openSections.sender}
        onToggle={() => toggleSection('sender')}
      >
        <div>
          <label htmlFor="sender-name" className={labelBase}>
            Full Name / Business Name
          </label>
          <input
            id="sender-name"
            type="text"
            className={inputBase}
            placeholder="Your name or studio"
            value={sender.name}
            onChange={(e) => onSenderChange({ ...sender, name: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="sender-address" className={labelBase}>
            Address
          </label>
          <textarea
            id="sender-address"
            rows={2}
            className={`${inputBase} resize-none`}
            placeholder="Street, city, country"
            value={sender.address}
            onChange={(e) => onSenderChange({ ...sender, address: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sender-email" className={labelBase}>
              Email
            </label>
            <input
              id="sender-email"
              type="email"
              className={inputBase}
              placeholder="you@example.com"
              value={sender.email}
              onChange={(e) => onSenderChange({ ...sender, email: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="sender-phone" className={labelBase}>
              Phone
            </label>
            <input
              id="sender-phone"
              type="tel"
              className={`${inputBase} tabular-nums`}
              placeholder="+1 555 0100"
              value={sender.phone}
              onChange={(e) => onSenderChange({ ...sender, phone: e.target.value })}
            />
          </div>
        </div>

        <div>
          <span className={labelBase}>Logo (max 500 KB)</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleLogoUpload}
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-slate-500" />
              {sender.logoDataUrl ? 'Replace logo' : 'Upload logo'}
            </button>

            {sender.logoDataUrl && (
              <div className="flex items-center gap-2">
                <img
                  src={sender.logoDataUrl}
                  alt="Uploaded logo"
                  className="h-9 w-auto max-w-[90px] rounded border border-slate-200 bg-white object-contain p-1"
                />
                <button
                  type="button"
                  onClick={() => onSenderChange({ ...sender, logoDataUrl: null })}
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove logo"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </AccordionCard>

      {/* 02 Client Details */}
      <AccordionCard
        number="02"
        title="Client Details"
        subtitle={clients.length > 0 ? `${clients.length} saved` : undefined}
        open={openSections.client}
        onToggle={() => toggleSection('client')}
      >
        <div>
          <label htmlFor="saved-clients-select" className={labelBase}>
            Saved Clients
          </label>
          <select
            id="saved-clients-select"
            className={inputBase}
            defaultValue=""
            onChange={(e) => {
              handleSelectSavedClient(e.target.value);
              e.target.value = '';
            }}
          >
            <option value="">
              {clients.length > 0
                ? 'Select a saved client...'
                : 'No saved clients yet'}
            </option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
                {client.company ? ` — ${client.company}` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="client-name" className={labelBase}>
              Client Name
            </label>
            <input
              id="client-name"
              type="text"
              className={inputBase}
              placeholder="Full name"
              value={draft.client.name}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  client: { ...draft.client, name: e.target.value },
                })
              }
            />
          </div>
          <div>
            <label htmlFor="client-company" className={labelBase}>
              Company
            </label>
            <input
              id="client-company"
              type="text"
              className={inputBase}
              placeholder="Company name"
              value={draft.client.company}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  client: { ...draft.client, company: e.target.value },
                })
              }
            />
          </div>
        </div>

        <div>
          <label htmlFor="client-address" className={labelBase}>
            Address
          </label>
          <textarea
            id="client-address"
            rows={2}
            className={`${inputBase} resize-none`}
            placeholder="Client address"
            value={draft.client.address}
            onChange={(e) =>
              onDraftChange({
                ...draft,
                client: { ...draft.client, address: e.target.value },
              })
            }
          />
        </div>

        <div>
          <label htmlFor="client-email" className={labelBase}>
            Email
          </label>
          <input
            id="client-email"
            type="email"
            className={inputBase}
            placeholder="client@company.com"
            value={draft.client.email}
            onChange={(e) =>
              onDraftChange({
                ...draft,
                client: { ...draft.client, email: e.target.value },
              })
            }
          />
        </div>

        <div className="pt-0.5">
          <button
            type="button"
            onClick={onSaveClient}
            disabled={!draft.client.name.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-slate-500" />
            Save client to list
          </button>
        </div>
      </AccordionCard>

      {/* 03 Invoice Details */}
      <AccordionCard
        number="03"
        title="Invoice Details"
        open={openSections.details}
        onToggle={() => toggleSection('details')}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="invoice-number" className={labelBase}>
              Invoice Number
            </label>
            <input
              id="invoice-number"
              type="text"
              className={`${inputBase} font-mono tabular-nums`}
              placeholder="INV-0001"
              value={draft.invoiceNumber}
              onChange={(e) =>
                onDraftChange({ ...draft, invoiceNumber: e.target.value })
              }
            />
          </div>

          <div>
            <label htmlFor="invoice-currency" className={labelBase}>
              Currency
            </label>
            <select
              id="invoice-currency"
              className={inputBase}
              value={draft.currency}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  currency: e.target.value as Currency,
                })
              }
            >
              {Object.values(Currency).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_META[code].label} ({CURRENCY_META[code].symbol}) —{' '}
                  {CURRENCY_META[code].name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="issue-date" className={labelBase}>
              Issue Date
            </label>
            <input
              id="issue-date"
              type="date"
              className={`${inputBase} tabular-nums`}
              value={draft.issueDate}
              onChange={(e) =>
                onDraftChange({ ...draft, issueDate: e.target.value })
              }
            />
          </div>
          <div>
            <label htmlFor="due-date" className={labelBase}>
              Due Date
            </label>
            <input
              id="due-date"
              type="date"
              className={`${inputBase} tabular-nums`}
              value={draft.dueDate}
              onChange={(e) =>
                onDraftChange({ ...draft, dueDate: e.target.value })
              }
            />
          </div>
        </div>
      </AccordionCard>

      {/* 04 Line Items */}
      <AccordionCard
        number="04"
        title="Line Items"
        subtitle={formatMoney(totals.total, draft.currency)}
        open={openSections.items}
        onToggle={() => toggleSection('items')}
      >
        <div className="space-y-3">
          {draft.items.map((item, idx) => (
            <div
              key={item.id}
              className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0"
            >
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <label
                    htmlFor={`item-desc-${item.id}`}
                    className="sr-only"
                  >
                    Item {idx + 1} description
                  </label>
                  <input
                    id={`item-desc-${item.id}`}
                    type="text"
                    className={inputBase}
                    placeholder="Work description (e.g. Website development)"
                    value={item.description}
                    onChange={(e) =>
                      updateItem(item.id, { description: e.target.value })
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="mt-1 rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove line item"
                  title="Remove line item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2 grid grid-cols-[88px_1fr_auto] items-end gap-2.5">
                <div>
                  <label
                    htmlFor={`item-qty-${item.id}`}
                    className="mb-1 block text-[11px] font-medium text-slate-500"
                  >
                    Qty / Hrs
                  </label>
                  <input
                    id={`item-qty-${item.id}`}
                    type="number"
                    min="0"
                    step="any"
                    className={`${inputBase} font-mono tabular-nums`}
                    value={item.quantity === 0 ? '' : item.quantity}
                    placeholder="1"
                    onChange={(e) =>
                      updateItem(item.id, {
                        quantity: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor={`item-rate-${item.id}`}
                    className="mb-1 block text-[11px] font-medium text-slate-500"
                  >
                    Rate ({CURRENCY_META[draft.currency].symbol})
                  </label>
                  <input
                    id={`item-rate-${item.id}`}
                    type="number"
                    min="0"
                    step="any"
                    className={`${inputBase} font-mono tabular-nums`}
                    value={item.rate === 0 ? '' : item.rate}
                    placeholder="0.00"
                    onChange={(e) =>
                      updateItem(item.id, {
                        rate: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                  />
                </div>

                <div className="pb-2 text-right">
                  <span className="block text-[10px] font-medium text-slate-400 uppercase">
                    Total
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                    {formatMoney(computeLineTotal(item), draft.currency)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Add line item
        </button>

        {/* Discount & Tax */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3.5 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="discount-value" className="text-xs font-medium text-slate-600">
                Discount
              </label>
              <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() =>
                    onDraftChange({ ...draft, discountType: DiscountType.FIXED })
                  }
                  className={`rounded px-2 py-0.5 transition-colors ${
                    draft.discountType === DiscountType.FIXED
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {CURRENCY_META[draft.currency].symbol}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDraftChange({ ...draft, discountType: DiscountType.PERCENT })
                  }
                  className={`rounded px-2 py-0.5 transition-colors ${
                    draft.discountType === DiscountType.PERCENT
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  %
                </button>
              </div>
            </div>
            <input
              id="discount-value"
              type="number"
              min="0"
              max={draft.discountType === DiscountType.PERCENT ? 100 : undefined}
              step="any"
              className={`${inputBase} font-mono tabular-nums`}
              placeholder="0"
              value={draft.discountValue === 0 ? '' : draft.discountValue}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  discountValue: Math.max(0, parseFloat(e.target.value) || 0),
                })
              }
            />
          </div>

          <div>
            <label htmlFor="tax-percent" className={labelBase}>
              Tax (%)
            </label>
            <input
              id="tax-percent"
              type="number"
              min="0"
              max="100"
              step="any"
              className={`${inputBase} font-mono tabular-nums`}
              placeholder="0"
              value={draft.taxPercent === 0 ? '' : draft.taxPercent}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  taxPercent: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)),
                })
              }
            />
          </div>
        </div>
      </AccordionCard>

      {/* 05 Payment Method */}
      <AccordionCard
        number="05"
        title="Payment Method"
        subtitle={PAYMENT_METHOD_META[selectedMethod].label}
        open={openSections.payment}
        onToggle={() => toggleSection('payment')}
      >
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
          {Object.values(PaymentMethodId).map((method) => {
            const active = selectedMethod === method;
            return (
              <button
                key={method}
                type="button"
                onClick={() =>
                  onDraftChange({
                    ...draft,
                    payment: { ...draft.payment, selected: method },
                  })
                }
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {PAYMENT_METHOD_META[method].shortLabel}
              </button>
            );
          })}
        </div>

        {selectedMethod === PaymentMethodId.BANK && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bank-name" className={labelBase}>
                Bank Name
              </label>
              <input
                id="bank-name"
                type="text"
                className={inputBase}
                placeholder="e.g. City Bank"
                value={draft.payment.bank.bankName}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    payment: {
                      ...draft.payment,
                      bank: { ...draft.payment.bank, bankName: e.target.value },
                    },
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="bank-acc-name" className={labelBase}>
                Account Name
              </label>
              <input
                id="bank-acc-name"
                type="text"
                className={inputBase}
                placeholder="Account holder"
                value={draft.payment.bank.accountName}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    payment: {
                      ...draft.payment,
                      bank: { ...draft.payment.bank, accountName: e.target.value },
                    },
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="bank-acc-no" className={labelBase}>
                Account Number
              </label>
              <input
                id="bank-acc-no"
                type="text"
                className={`${inputBase} font-mono tabular-nums`}
                placeholder="Account number"
                value={draft.payment.bank.accountNumber}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    payment: {
                      ...draft.payment,
                      bank: { ...draft.payment.bank, accountNumber: e.target.value },
                    },
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="bank-routing" className={labelBase}>
                Routing / SWIFT
              </label>
              <input
                id="bank-routing"
                type="text"
                className={`${inputBase} font-mono tabular-nums`}
                placeholder="Optional"
                value={draft.payment.bank.routingOrSwift}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    payment: {
                      ...draft.payment,
                      bank: { ...draft.payment.bank, routingOrSwift: e.target.value },
                    },
                  })
                }
              />
            </div>
          </div>
        )}

        {selectedMethod === PaymentMethodId.PAYONEER && (
          <div>
            <label htmlFor="payoneer-email" className={labelBase}>
              Payoneer Email
            </label>
            <input
              id="payoneer-email"
              type="email"
              className={inputBase}
              placeholder="payoneer@example.com"
              value={draft.payment.payoneer.email}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  payment: {
                    ...draft.payment,
                    payoneer: { email: e.target.value },
                  },
                })
              }
            />
          </div>
        )}

        {selectedMethod === PaymentMethodId.BKASH && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bkash-number" className={labelBase}>
                bKash Number
              </label>
              <input
                id="bkash-number"
                type="tel"
                className={`${inputBase} font-mono tabular-nums`}
                placeholder="01XXXXXXXXX"
                value={draft.payment.bkash.number}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    payment: {
                      ...draft.payment,
                      bkash: { ...draft.payment.bkash, number: e.target.value },
                    },
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="bkash-type" className={labelBase}>
                Account Type
              </label>
              <select
                id="bkash-type"
                className={inputBase}
                value={draft.payment.bkash.accountType}
                onChange={(e) =>
                  onDraftChange({
                    ...draft,
                    payment: {
                      ...draft.payment,
                      bkash: {
                        ...draft.payment.bkash,
                        accountType: e.target.value as 'Personal' | 'Merchant' | 'Agent',
                      },
                    },
                  })
                }
              >
                <option value="Personal">Personal</option>
                <option value="Merchant">Merchant</option>
                <option value="Agent">Agent</option>
              </select>
            </div>
          </div>
        )}

        {selectedMethod === PaymentMethodId.PAYPAL && (
          <div>
            <label htmlFor="paypal-email" className={labelBase}>
              PayPal Email
            </label>
            <input
              id="paypal-email"
              type="email"
              className={inputBase}
              placeholder="paypal@example.com"
              value={draft.payment.paypal.email}
              onChange={(e) =>
                onDraftChange({
                  ...draft,
                  payment: {
                    ...draft.payment,
                    paypal: { email: e.target.value },
                  },
                })
              }
            />
          </div>
        )}
      </AccordionCard>

      {/* 06 Notes & Terms */}
      <AccordionCard
        number="06"
        title="Notes & Terms"
        open={openSections.notes}
        onToggle={() => toggleSection('notes')}
      >
        <div>
          <label htmlFor="invoice-notes" className={labelBase}>
            Note / Thank You Message
          </label>
          <textarea
            id="invoice-notes"
            rows={3}
            className={`${inputBase} resize-none`}
            placeholder="Thank you for your business."
            value={draft.notes}
            onChange={(e) => onDraftChange({ ...draft, notes: e.target.value })}
          />
        </div>
      </AccordionCard>
    </div>
  );
}
