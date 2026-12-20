import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2, Plus, Save } from 'lucide-react';
import {
  AppTab,
  ClientInfo,
  ClientRecord,
  InvoiceDraft,
  InvoiceRecord,
  InvoiceStatus,
  PaymentDetails,
  SenderProfile,
  TemplateId,
} from './types/invoice';
import {
  ACCENT_SWATCHES,
  computeInvoiceTotals,
  createId,
  createNewDraft,
  DEFAULT_PAYMENT,
  DEFAULT_SENDER,
  downloadBackupJson,
  getNextInvoiceNumber,
  loadFromStorage,
  saveToStorage,
  STORAGE_KEYS,
  validateBackupPayload,
} from './utils/invoice';
import { InvoiceForm } from './components/InvoiceForm';
import { InvoicePreview } from './components/InvoicePreview';
import { HistoryView } from './components/HistoryView';
import { ClientsView } from './components/ClientsView';
import { ConfirmModal } from './components/ConfirmModal';
import { Toast, ToastMessage } from './components/Toast';
import { downloadInvoicePdf } from './utils/pdf';

interface StoredPrefs {
  template: TemplateId;
  accentColor: string;
  payment: PaymentDetails;
}

const DEFAULT_PREFS: StoredPrefs = {
  template: TemplateId.ELEGANT,
  accentColor: ACCENT_SWATCHES[0].hex,
  payment: DEFAULT_PAYMENT,
};

function TemplateIcon({ kind }: { kind: TemplateId }) {
  if (kind === TemplateId.CLASSIC) {
    return (
      <svg
        width="14"
        height="16"
        viewBox="0 0 14 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="0.75"
          y="0.75"
          width="12.5"
          height="14.5"
          rx="1.5"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <rect x="2.5" y="2.75" width="9" height="2" rx="0.5" fill="currentColor" />
        <line x1="2.5" y1="7" x2="11.5" y2="7" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        <line x1="2.5" y1="9.5" x2="11.5" y2="9.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        <line x1="2.5" y1="12" x2="7.5" y2="12" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      </svg>
    );
  }
  if (kind === TemplateId.MODERN) {
    return (
      <svg
        width="14"
        height="16"
        viewBox="0 0 14 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="0.75"
          y="0.75"
          width="12.5"
          height="14.5"
          rx="1.5"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <rect x="0.75" y="0.75" width="12.5" height="4.25" rx="1.2" fill="currentColor" />
        <line x1="2.5" y1="7.5" x2="11.5" y2="7.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        <line x1="2.5" y1="10" x2="11.5" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        <rect x="7" y="11.8" width="4.5" height="1.6" rx="0.4" fill="currentColor" opacity="0.65" />
      </svg>
    );
  }
  return (
    <svg
      width="14"
      height="16"
      viewBox="0 0 14 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="0.75"
        y="0.75"
        width="12.5"
        height="14.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <line x1="4" y1="3.2" x2="10" y2="3.2" stroke="currentColor" strokeWidth="1.2" />
      <line x1="5" y1="5.3" x2="9" y2="5.3" stroke="currentColor" strokeWidth="0.9" opacity="0.6" />
      <line x1="2.5" y1="7.3" x2="11.5" y2="7.3" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
      <line x1="2.5" y1="10" x2="11.5" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <line x1="2.5" y1="12.5" x2="11.5" y2="12.5" stroke="currentColor" strokeWidth="1" opacity="0.45" />
    </svg>
  );
}

export default function App() {
  const [sender, setSender] = useState<SenderProfile>(() => ({
    ...DEFAULT_SENDER,
    ...loadFromStorage<Partial<SenderProfile>>(STORAGE_KEYS.SENDER, {}),
  }));

  const [clients, setClients] = useState<ClientRecord[]>(() =>
    loadFromStorage<ClientRecord[]>(STORAGE_KEYS.CLIENTS, [])
  );

  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() =>
    loadFromStorage<InvoiceRecord[]>(STORAGE_KEYS.INVOICES, [])
  );

  const [prefs, setPrefs] = useState<StoredPrefs>(() => {
    const stored = loadFromStorage<Partial<StoredPrefs>>(STORAGE_KEYS.PREFS, {});
    return {
      template: stored.template ?? DEFAULT_PREFS.template,
      accentColor: stored.accentColor ?? DEFAULT_PREFS.accentColor,
      payment: stored.payment
        ? { ...DEFAULT_PAYMENT, ...stored.payment }
        : JSON.parse(JSON.stringify(DEFAULT_PAYMENT)),
    };
  });

  const [draft, setDraft] = useState<InvoiceDraft>(() =>
    createNewDraft(
      loadFromStorage<InvoiceRecord[]>(STORAGE_KEYS.INVOICES, []),
      {
        template:
          loadFromStorage<Partial<StoredPrefs>>(STORAGE_KEYS.PREFS, {}).template ??
          DEFAULT_PREFS.template,
        accentColor:
          loadFromStorage<Partial<StoredPrefs>>(STORAGE_KEYS.PREFS, {}).accentColor ??
          DEFAULT_PREFS.accentColor,
        payment:
          loadFromStorage<Partial<StoredPrefs>>(STORAGE_KEYS.PREFS, {}).payment ??
          DEFAULT_PAYMENT,
      }
    )
  );

  const [activeTab, setActiveTab] = useState<AppTab>('create');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [isDirty, setIsDirty] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    onConfirm: () => {},
  });

  const toastTimerRef = useRef<number | null>(null);
  const customColorRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  // Persist sender, clients, invoices, preferences
  useEffect(() => {
    const res = saveToStorage(STORAGE_KEYS.SENDER, sender);
    if (!res.ok) showToast('error', res.error);
  }, [sender, showToast]);

  useEffect(() => {
    const res = saveToStorage(STORAGE_KEYS.CLIENTS, clients);
    if (!res.ok) showToast('error', res.error);
  }, [clients, showToast]);

  useEffect(() => {
    const res = saveToStorage(STORAGE_KEYS.INVOICES, invoices);
    if (!res.ok) showToast('error', res.error);
  }, [invoices, showToast]);

  useEffect(() => {
    const res = saveToStorage(STORAGE_KEYS.PREFS, prefs);
    if (!res.ok) showToast('error', res.error);
  }, [prefs, showToast]);

  // Keep CSS accent variable synced
  useEffect(() => {
    document.documentElement.style.setProperty('--accent-color', draft.accentColor);
  }, [draft.accentColor]);

  // Keep active invoice status visible if editing a saved invoice
  const activeSavedRecord = invoices.find((i) => i.id === draft.id);

  const handleDraftChange = (next: InvoiceDraft) => {
    setDraft(next);
    setIsDirty(true);
    // Keep payment defaults synced so future invoices inherit your details
    if (JSON.stringify(next.payment) !== JSON.stringify(prefs.payment)) {
      setPrefs((prev) => ({ ...prev, payment: next.payment }));
    }
  };

  const handleTemplateChange = (template: TemplateId) => {
    setDraft((prev) => ({ ...prev, template }));
    setPrefs((prev) => ({ ...prev, template }));
  };

  const handleAccentChange = (accentColor: string) => {
    setDraft((prev) => ({ ...prev, accentColor }));
    setPrefs((prev) => ({ ...prev, accentColor }));
  };

  const handleSaveInvoice = useCallback(() => {
    const trimmedNumber = draft.invoiceNumber.trim();
    if (!trimmedNumber) {
      showToast('error', 'Please enter an invoice number before saving.');
      return;
    }

    const collision = invoices.find(
      (i) =>
        i.id !== draft.id &&
        i.invoiceNumber.trim().toLowerCase() === trimmedNumber.toLowerCase()
    );
    if (collision) {
      showToast(
        'error',
        `Invoice number ${trimmedNumber} already exists. Please choose a unique number.`
      );
      return;
    }

    const totals = computeInvoiceTotals(draft);
    const existing = invoices.find((i) => i.id === draft.id);

    const record: InvoiceRecord = {
      ...draft,
      invoiceNumber: trimmedNumber,
      sender: { ...sender },
      status: existing?.status ?? InvoiceStatus.UNPAID,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      total: totals.total,
      savedAt: new Date().toISOString(),
    };

    setInvoices((prev) => {
      const idx = prev.findIndex((i) => i.id === record.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = record;
        return copy;
      }
      return [record, ...prev];
    });

    setIsDirty(false);
    showToast(
      'success',
      existing
        ? `Updated ${record.invoiceNumber} in history.`
        : `Saved ${record.invoiceNumber} to history.`
    );
  }, [draft, invoices, sender, showToast]);

  // Keyboard shortcut: Cmd/Ctrl + S to save invoice
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (activeTab === 'create') {
          e.preventDefault();
          handleSaveInvoice();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleSaveInvoice]);

  const startFreshInvoice = () => {
    const fresh = createNewDraft(invoices, prefs);
    setDraft(fresh);
    setIsDirty(false);
    setActiveTab('create');
    setMobilePane('edit');
    showToast('success', `Started new invoice ${fresh.invoiceNumber}.`);
  };

  const handleRequestNew = () => {
    if (isDirty) {
      setConfirmState({
        open: true,
        title: 'Start a new invoice?',
        description:
          'You have unsaved changes on the current invoice. Save first if you want to keep it in your history.',
        confirmLabel: 'Discard & New',
        destructive: true,
        onConfirm: () => {
          setConfirmState((prev) => ({ ...prev, open: false }));
          startFreshInvoice();
        },
      });
      return;
    }
    startFreshInvoice();
  };

  const handleSaveClientFromDraft = () => {
    const name = draft.client.name.trim();
    if (!name) return;

    const existingIdx = clients.findIndex(
      (c) =>
        c.name.trim().toLowerCase() === name.toLowerCase() &&
        c.company.trim().toLowerCase() === draft.client.company.trim().toLowerCase()
    );

    if (existingIdx >= 0) {
      const updated = [...clients];
      updated[existingIdx] = {
        ...updated[existingIdx],
        name,
        company: draft.client.company.trim(),
        address: draft.client.address.trim(),
        email: draft.client.email.trim(),
        updatedAt: new Date().toISOString(),
      };
      setClients(updated);
      showToast('success', `Updated ${name} in saved clients.`);
    } else {
      const record: ClientRecord = {
        id: createId('cli'),
        name,
        company: draft.client.company.trim(),
        address: draft.client.address.trim(),
        email: draft.client.email.trim(),
        updatedAt: new Date().toISOString(),
      };
      setClients((prev) => [record, ...prev]);
      showToast('success', `Saved ${name} to client list.`);
    }
  };

  const handleAddOrUpdateClient = (info: ClientInfo, editId?: string) => {
    if (editId) {
      setClients((prev) =>
        prev.map((c) =>
          c.id === editId
            ? { ...c, ...info, updatedAt: new Date().toISOString() }
            : c
        )
      );
      showToast('success', `Updated ${info.name}.`);
    } else {
      setClients((prev) => [
        {
          id: createId('cli'),
          ...info,
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      showToast('success', `Added ${info.name} to saved clients.`);
    }
  };

  const handleDeleteClient = (client: ClientRecord) => {
    setConfirmState({
      open: true,
      title: `Delete ${client.name}?`,
      description:
        'This removes the client from your saved list. Existing invoices will not be affected.',
      confirmLabel: 'Delete Client',
      destructive: true,
      onConfirm: () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        setClients((prev) => prev.filter((c) => c.id !== client.id));
        showToast('success', `Removed ${client.name}.`);
      },
    });
  };

  const handleUseClient = (client: ClientRecord) => {
    setDraft((prev) => ({
      ...prev,
      client: {
        name: client.name,
        company: client.company,
        address: client.address,
        email: client.email,
      },
    }));
    setIsDirty(true);
    setActiveTab('create');
    setMobilePane('edit');
    showToast('success', `Loaded ${client.name} into current invoice.`);
  };

  const handleOpenInvoice = (record: InvoiceRecord) => {
    setDraft({
      id: record.id,
      invoiceNumber: record.invoiceNumber,
      issueDate: record.issueDate,
      dueDate: record.dueDate,
      currency: record.currency,
      client: { ...record.client },
      items: record.items.map((i) => ({ ...i })),
      discountType: record.discountType,
      discountValue: record.discountValue,
      taxPercent: record.taxPercent,
      payment: JSON.parse(JSON.stringify(record.payment)),
      notes: record.notes,
      template: record.template,
      accentColor: record.accentColor,
    });
    setIsDirty(false);
    setActiveTab('create');
    setMobilePane('preview');
  };

  const handleDuplicateInvoice = (record: InvoiceRecord) => {
    const nextNumber = getNextInvoiceNumber(invoices);
    setDraft({
      id: createId('inv'),
      invoiceNumber: nextNumber,
      issueDate: record.issueDate,
      dueDate: record.dueDate,
      currency: record.currency,
      client: { ...record.client },
      items: record.items.map((i) => ({ ...i, id: createId('item') })),
      discountType: record.discountType,
      discountValue: record.discountValue,
      taxPercent: record.taxPercent,
      payment: JSON.parse(JSON.stringify(record.payment)),
      notes: record.notes,
      template: record.template,
      accentColor: record.accentColor,
    });
    setIsDirty(true);
    setActiveTab('create');
    setMobilePane('edit');
    showToast('success', `Duplicated as ${nextNumber}.`);
  };

  const handleToggleInvoiceStatus = (id: string) => {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id
          ? {
              ...inv,
              status:
                inv.status === InvoiceStatus.PAID
                  ? InvoiceStatus.UNPAID
                  : InvoiceStatus.PAID,
            }
          : inv
      )
    );
  };

  const handleDeleteInvoice = (record: InvoiceRecord) => {
    setConfirmState({
      open: true,
      title: `Delete ${record.invoiceNumber}?`,
      description:
        'This permanently deletes the invoice from your browser history.',
      confirmLabel: 'Delete Invoice',
      destructive: true,
      onConfirm: () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        setInvoices((prev) => prev.filter((i) => i.id !== record.id));
        showToast('success', `Deleted ${record.invoiceNumber}.`);
      },
    });
  };

  const handlePrintPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const fileName = await downloadInvoicePdf(
        draft,
        sender,
        activeSavedRecord?.status
      );
      showToast('success', `Downloaded ${fileName}.`);
    } catch {
      showToast('error', 'Could not generate PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleExportBackup = () => {
    downloadBackupJson({
      version: 1,
      exportedAt: new Date().toISOString(),
      sender,
      clients,
      invoices,
      preferences: prefs,
    });
    showToast('success', 'Backup JSON downloaded.');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const validated = validateBackupPayload(parsed);
        if (!validated) {
          showToast('error', 'Invalid backup file format.');
          return;
        }
        setConfirmState({
          open: true,
          title: 'Restore from backup?',
          description: `This will replace your current data with ${validated.invoices.length} invoice(s), ${validated.clients.length} client(s), and saved profile from this backup file.`,
          confirmLabel: 'Restore Backup',
          onConfirm: () => {
            setConfirmState((prev) => ({ ...prev, open: false }));
            setSender(validated.sender);
            setClients(validated.clients);
            setInvoices(validated.invoices);
            setPrefs(validated.preferences);
            setDraft(createNewDraft(validated.invoices, validated.preferences));
            setIsDirty(false);
            showToast('success', 'Backup restored successfully.');
          },
        });
      } catch {
        showToast('error', 'Could not parse the backup JSON file.');
      }
    };
    reader.onerror = () => {
      showToast('error', 'Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const isCustomColor = !ACCENT_SWATCHES.some(
    (s) => s.hex.toLowerCase() === draft.accentColor.toLowerCase()
  );

  return (
    <div className="min-h-screen bg-[#f3f4f6] text-slate-900">
      {/* Top Bar (3-zone contract: Wordmark — Nav Links — Single Primary Action) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left focus:outline-none"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <FileText className="h-4 w-4" />
            </span>
            <span className="text-[16px] tracking-tight text-slate-900">
              <strong className="font-bold">Invoice</strong>{' '}
              <span className="font-normal text-slate-500">Generator</span>
            </span>
          </button>

          {/* Zone 2: Primary Navigation Links */}
          <nav
            className="flex items-center gap-4 sm:gap-7"
            aria-label="Primary navigation"
          >
            {(
              [
                { id: 'create', label: 'Create' },
                { id: 'history', label: `History${invoices.length > 0 ? ` (${invoices.length})` : ''}` },
                { id: 'clients', label: `Clients${clients.length > 0 ? ` (${clients.length})` : ''}` },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-slate-900'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute right-0 -bottom-[17px] left-0 h-[2px] rounded-full"
                      style={{ backgroundColor: draft.accentColor }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden shrink-0 sm:flex sm:items-center">
            {activeTab === 'create' ? (
              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={downloadingPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {downloadingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {downloadingPdf ? 'Generating...' : 'Download PDF'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                New Invoice
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {activeTab === 'create' && (
        <main className="mx-auto max-w-[1600px]">
          {/* Mobile Pane Switcher */}
          <div className="no-print sticky top-16 z-20 border-b border-slate-200 bg-white px-4 py-2.5 lg:hidden">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMobilePane('edit')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mobilePane === 'edit'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Edit Form
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mobilePane === 'preview'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Live Preview
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(380px,456px)_1fr]">
            {/* Left Pane: Form Editor */}
            <aside
              className={`no-print workspace-scroll border-slate-200 bg-[#f7f8fa] px-4 py-5 sm:px-5 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:border-r animate-enter ${
                mobilePane === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              <InvoiceForm
                sender={sender}
                draft={draft}
                clients={clients}
                onSenderChange={setSender}
                onDraftChange={handleDraftChange}
                onSaveClient={handleSaveClientFromDraft}
                onLogoError={(msg) => showToast('error', msg)}
              />
            </aside>

            {/* Right Pane: Live Preview & Customization Toolbar */}
            <section
              className={`print-only-root workspace-scroll px-4 py-5 sm:px-6 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:px-8 lg:py-6 animate-enter-delayed ${
                mobilePane === 'edit' ? 'hidden lg:block' : 'block'
              }`}
            >
              {/* Preview Toolbar matching screenshot layout */}
              <div className="no-print mx-auto mb-5 max-w-[760px] rounded-xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Template Switchers */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: TemplateId.CLASSIC, label: 'Classic' },
                        { id: TemplateId.MODERN, label: 'Modern' },
                        { id: TemplateId.ELEGANT, label: 'Elegant' },
                      ] as const
                    ).map((tpl) => {
                      const active = draft.template === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleTemplateChange(tpl.id)}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                            active
                              ? 'border-slate-800 bg-slate-50 text-slate-900 shadow-xs'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                          }`}
                        >
                          <TemplateIcon kind={tpl.id} />
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Accent Color Swatches + Custom Color */}
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_SWATCHES.map((swatch) => {
                      const selected =
                        draft.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          onClick={() => handleAccentChange(swatch.hex)}
                          className={`h-6 w-6 rounded-full transition-transform hover:scale-110 focus:outline-none ${
                            selected ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                          title={swatch.label}
                          aria-label={`Use ${swatch.label} accent color`}
                          aria-pressed={selected}
                        />
                      );
                    })}

                    <input
                      ref={customColorRef}
                      type="color"
                      value={draft.accentColor}
                      onChange={(e) => handleAccentChange(e.target.value)}
                      className="sr-only"
                      aria-label="Choose custom accent color"
                    />
                    <button
                      type="button"
                      onClick={() => customColorRef.current?.click()}
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold transition-transform hover:scale-110 ${
                        isCustomColor
                          ? 'border-transparent text-white ring-2 ring-slate-900 ring-offset-2'
                          : 'border-slate-300 bg-white text-slate-500 hover:border-slate-500'
                      }`}
                      style={
                        isCustomColor ? { backgroundColor: draft.accentColor } : undefined
                      }
                      title="Custom accent color"
                      aria-label="Pick custom accent color"
                    >
                      {!isCustomColor && '+'}
                    </button>
                  </div>
                </div>

                {/* Action Buttons Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRequestNew}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5 text-slate-500" />
                      New
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveInvoice}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5 text-slate-500" />
                      {activeSavedRecord ? 'Update Saved' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintPdf}
                      disabled={downloadingPdf}
                      className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                      style={{ backgroundColor: draft.accentColor }}
                    >
                      {downloadingPdf ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {downloadingPdf ? 'Generating...' : 'Download PDF'}
                    </button>
                  </div>

                  {isDirty && (
                    <span className="text-xs text-slate-400">Unsaved changes</span>
                  )}
                </div>
              </div>

              {/* A4 Live Invoice Paper */}
              <div className="pb-12">
                <InvoicePreview
                  draft={draft}
                  sender={sender}
                  status={activeSavedRecord?.status}
                />
              </div>
            </section>
          </div>
        </main>
      )}

      {activeTab === 'history' && (
        <main className="no-print">
          <HistoryView
            invoices={invoices}
            onOpenInvoice={handleOpenInvoice}
            onDuplicateInvoice={handleDuplicateInvoice}
            onToggleStatus={handleToggleInvoiceStatus}
            onDeleteInvoice={handleDeleteInvoice}
            onCreateNew={handleRequestNew}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        </main>
      )}

      {activeTab === 'clients' && (
        <main className="no-print">
          <ClientsView
            clients={clients}
            onAddOrUpdateClient={handleAddOrUpdateClient}
            onDeleteClient={handleDeleteClient}
            onUseClient={handleUseClient}
          />
        </main>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        destructive={confirmState.destructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
