import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { InvoiceRecord, InvoiceStatus } from '../types/invoice';
import {
  formatDisplayDate,
  formatMoney,
  groupTotalsByCurrency,
} from '../utils/invoice';

interface HistoryViewProps {
  invoices: InvoiceRecord[];
  onOpenInvoice: (invoice: InvoiceRecord) => void;
  onDuplicateInvoice: (invoice: InvoiceRecord) => void;
  onToggleStatus: (id: string) => void;
  onDeleteInvoice: (invoice: InvoiceRecord) => void;
  onCreateNew: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

type StatusFilter = 'all' | 'unpaid' | 'paid';

function CurrencyGroupReadout({
  groups,
  emptyLabel = '$0.00',
  valueClassName = 'text-slate-900',
}: {
  groups: ReturnType<typeof groupTotalsByCurrency>;
  emptyLabel?: string;
  valueClassName?: string;
}) {
  if (groups.length === 0) {
    return (
      <p className={`font-mono text-xl font-semibold tabular-nums ${valueClassName}`}>
        {emptyLabel}
      </p>
    );
  }
  return (
    <div className="space-y-0.5">
      {groups.map((g) => (
        <p
          key={g.currency}
          className={`font-mono text-xl leading-tight font-semibold tabular-nums ${valueClassName}`}
        >
          {formatMoney(g.amount, g.currency)}{' '}
          <span className="text-xs font-medium text-slate-400">{g.currency}</span>
        </p>
      ))}
    </div>
  );
}

export function HistoryView({
  invoices,
  onOpenInvoice,
  onDuplicateInvoice,
  onToggleStatus,
  onDeleteInvoice,
  onCreateNew,
  onExportBackup,
  onImportBackup,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const importInputRef = useRef<HTMLInputElement>(null);

  const paidGroups = useMemo(
    () => groupTotalsByCurrency(invoices, InvoiceStatus.PAID),
    [invoices]
  );
  const unpaidGroups = useMemo(
    () => groupTotalsByCurrency(invoices, InvoiceStatus.UNPAID),
    [invoices]
  );

  const unpaidCount = useMemo(
    () => invoices.filter((i) => i.status === InvoiceStatus.UNPAID).length,
    [invoices]
  );
  const paidCount = useMemo(
    () => invoices.filter((i) => i.status === InvoiceStatus.PAID).length,
    [invoices]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
      .filter((inv) => {
        if (statusFilter === 'paid' && inv.status !== InvoiceStatus.PAID) return false;
        if (statusFilter === 'unpaid' && inv.status !== InvoiceStatus.UNPAID) return false;
        if (!q) return true;
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.client.name.toLowerCase().includes(q) ||
          inv.client.company.toLowerCase().includes(q) ||
          inv.client.email.toLowerCase().includes(q)
        );
      });
  }, [invoices, search, statusFilter]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackup(file);
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-[1140px] px-4 py-7 sm:px-6 lg:py-9 animate-enter">
      {/* Page Title & Backup Actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Invoice History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track paid and unpaid invoices stored in this browser. Export a JSON backup anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            Import Backup
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Export Backup
          </button>
        </div>
      </div>

      {/* Summary Strip (single-level hairline grid, currency-grouped) */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Invoices</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {invoices.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {paidCount} paid · {unpaidCount} unpaid
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Outstanding (Unpaid)</p>
          <div className="mt-2">
            <CurrencyGroupReadout
              groups={unpaidGroups}
              emptyLabel="0.00"
              valueClassName="text-amber-700"
            />
          </div>
          <p className="mt-1 text-xs text-slate-400">Grouped by currency</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Collected (Paid)</p>
          <div className="mt-2">
            <CurrencyGroupReadout
              groups={paidGroups}
              emptyLabel="0.00"
              valueClassName="text-emerald-700"
            />
          </div>
          <p className="mt-1 text-xs text-slate-400">Grouped by currency</p>
        </div>
      </div>

      {/* Toolbar: Search & Filter */}
      <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5"
            placeholder="Search invoice # or client..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(
            [
              { id: 'all', label: `All (${invoices.length})` },
              { id: 'unpaid', label: `Unpaid (${unpaidCount})` },
              { id: 'paid', label: `Paid (${paidCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table or Empty State */}
      {invoices.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <FilePlus2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            No saved invoices yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500">
            Create your first invoice and click Save to keep a record here with payment tracking.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            Create First Invoice
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No invoices match your filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('all');
            }}
            className="mt-3 text-xs font-medium text-slate-900 underline underline-offset-4 hover:text-slate-600"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 whitespace-nowrap">Issued</th>
                  <th className="px-4 py-3 whitespace-nowrap">Due</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inv) => {
                  const isPaid = inv.status === InvoiceStatus.PAID;
                  return (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(inv)}
                          className="font-mono text-[13px] font-semibold text-slate-900 tabular-nums hover:underline"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 leading-tight">
                          {inv.client.name || 'Unnamed Client'}
                        </p>
                        {inv.client.company && (
                          <p className="text-xs text-slate-500">{inv.client.company}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(inv.issueDate)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayDate(inv.dueDate)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[13px] font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(inv.total, inv.currency)}
                        <span className="ml-1 text-[11px] font-normal text-slate-400">
                          {inv.currency}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(inv.id)}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            isPaid
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                          title={`Click to mark as ${isPaid ? 'Unpaid' : 'Paid'}`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          {isPaid ? 'Paid' : 'Unpaid'}
                        </button>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(inv)}
                            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            title="Open & Edit"
                            aria-label={`Open ${inv.invoiceNumber}`}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateInvoice(inv)}
                            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            title="Duplicate as new invoice"
                            aria-label={`Duplicate ${inv.invoiceNumber}`}
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteInvoice(inv)}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            title="Delete invoice"
                            aria-label={`Delete ${inv.invoiceNumber}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
