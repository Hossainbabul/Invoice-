import {
  AccentSwatch,
  AppBackupPayload,
  ClientRecord,
  Currency,
  DiscountType,
  InvoiceDraft,
  InvoiceRecord,
  InvoiceStatus,
  LineItem,
  PaymentDetails,
  PaymentMethodId,
  SenderProfile,
  TemplateId,
} from '../types/invoice';

export const STORAGE_KEYS = {
  SENDER: 'fig_sender_profile_v1',
  CLIENTS: 'fig_clients_v1',
  INVOICES: 'fig_invoices_v1',
  PREFS: 'fig_preferences_v1',
} as const;

export const MAX_LOGO_BYTES = 500 * 1024; // 500 KB

export const CURRENCY_META: Record<
  Currency,
  { symbol: string; label: string; name: string }
> = {
  [Currency.USD]: { symbol: '$', label: 'USD', name: 'US Dollar' },
  [Currency.BDT]: { symbol: '৳', label: 'BDT', name: 'Bangladeshi Taka' },
  [Currency.EUR]: { symbol: '€', label: 'EUR', name: 'Euro' },
  [Currency.GBP]: { symbol: '£', label: 'GBP', name: 'British Pound' },
};

export const PAYMENT_METHOD_META: Record<
  PaymentMethodId,
  { label: string; shortLabel: string }
> = {
  [PaymentMethodId.BANK]: { label: 'Bank Transfer', shortLabel: 'Bank' },
  [PaymentMethodId.PAYONEER]: { label: 'Payoneer', shortLabel: 'Payoneer' },
  [PaymentMethodId.BKASH]: { label: 'bKash', shortLabel: 'bKash' },
  [PaymentMethodId.PAYPAL]: { label: 'PayPal', shortLabel: 'PayPal' },
};

export const ACCENT_SWATCHES: AccentSwatch[] = [
  { id: 'navy', label: 'Deep Navy', hex: '#1e3a5f', soft: '#eef3f8' },
  { id: 'indigo', label: 'Royal Indigo', hex: '#4f46e5', soft: '#eef2ff' },
  { id: 'teal', label: 'Pine Teal', hex: '#1f6e5c', soft: '#ecf7f4' },
  { id: 'forest', label: 'Forest Green', hex: '#2e7d32', soft: '#eef7ee' },
  { id: 'burgundy', label: 'Burgundy', hex: '#9f2b47', soft: '#fbeef1' },
  { id: 'rust', label: 'Terracotta', hex: '#b4532a', soft: '#fbf1ec' },
  { id: 'slate', label: 'Charcoal', hex: '#374151', soft: '#f1f3f5' },
];

export const DEFAULT_SENDER: SenderProfile = {
  name: '',
  address: '',
  email: '',
  phone: '',
  logoDataUrl: null,
};

export const DEFAULT_PAYMENT: PaymentDetails = {
  selected: PaymentMethodId.PAYONEER,
  bank: {
    bankName: '',
    accountName: '',
    accountNumber: '',
    routingOrSwift: '',
  },
  payoneer: {
    email: '',
  },
  bkash: {
    number: '',
    accountType: 'Personal',
  },
  paypal: {
    email: '',
  },
};

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency: Currency): string {
  const safe = roundMoney(amount);
  const symbol = CURRENCY_META[currency]?.symbol ?? '$';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const [y, m, d] = parts;
  const month = MONTH_SHORT[m - 1] ?? '';
  return `${String(d).padStart(2, '0')} ${month} ${y}`;
}

export function createEmptyLineItem(): LineItem {
  return {
    id: createId('item'),
    description: '',
    quantity: 1,
    rate: 0,
  };
}

export function computeLineTotal(item: LineItem): number {
  const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
  const rate = Number.isFinite(item.rate) && item.rate > 0 ? item.rate : 0;
  return roundMoney(qty * rate);
}

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
}

export function computeInvoiceTotals(draft: Pick<
  InvoiceDraft,
  'items' | 'discountType' | 'discountValue' | 'taxPercent'
>): InvoiceTotals {
  const subtotal = roundMoney(
    draft.items.reduce((sum, item) => sum + computeLineTotal(item), 0)
  );

  const rawDiscount =
    Number.isFinite(draft.discountValue) && draft.discountValue > 0
      ? draft.discountValue
      : 0;

  let discountAmount = 0;
  if (draft.discountType === DiscountType.PERCENT) {
    const pct = Math.min(rawDiscount, 100);
    discountAmount = roundMoney((subtotal * pct) / 100);
  } else {
    discountAmount = roundMoney(Math.min(rawDiscount, subtotal));
  }

  const afterDiscount = Math.max(0, roundMoney(subtotal - discountAmount));
  const rawTax =
    Number.isFinite(draft.taxPercent) && draft.taxPercent > 0
      ? Math.min(draft.taxPercent, 100)
      : 0;
  const taxAmount = roundMoney((afterDiscount * rawTax) / 100);
  const total = roundMoney(afterDiscount + taxAmount);

  return { subtotal, discountAmount, taxAmount, total };
}

export function getNextInvoiceNumber(existing: InvoiceRecord[]): string {
  let maxNum = 0;
  for (const inv of existing) {
    const match = String(inv.invoiceNumber || '').match(/(\d+)\s*$/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  const next = maxNum + 1;
  return `INV-${String(next).padStart(4, '0')}`;
}

export function createNewDraft(
  existing: InvoiceRecord[],
  prefs?: {
    template: TemplateId;
    accentColor: string;
    payment: PaymentDetails;
  }
): InvoiceDraft {
  const today = toIsoDate(new Date());
  return {
    id: createId('inv'),
    invoiceNumber: getNextInvoiceNumber(existing),
    issueDate: today,
    dueDate: addDaysIso(today, 14),
    currency: Currency.USD,
    client: {
      name: '',
      company: '',
      address: '',
      email: '',
    },
    items: [createEmptyLineItem()],
    discountType: DiscountType.FIXED,
    discountValue: 0,
    taxPercent: 0,
    payment: prefs?.payment
      ? JSON.parse(JSON.stringify(prefs.payment))
      : JSON.parse(JSON.stringify(DEFAULT_PAYMENT)),
    notes: 'Thank you for your business.',
    template: prefs?.template ?? TemplateId.ELEGANT,
    accentColor: prefs?.accentColor ?? ACCENT_SWATCHES[0].hex,
  };
}

export function hexToSoftTint(hex: string, alpha = 0.08): string {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) return '#f1f5f9';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '#f1f5f9';
  const mix = (channel: number) => Math.round(255 * (1 - alpha) + channel * alpha);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): { ok: true } | { ok: false; error: string } {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage is full. Try removing or compressing your logo, or export a JSON backup.'
        : 'Could not save data to browser storage.',
    };
  }
}

export function groupTotalsByCurrency(
  invoices: InvoiceRecord[],
  statusFilter?: InvoiceStatus
): Array<{ currency: Currency; amount: number; count: number }> {
  const map = new Map<Currency, { amount: number; count: number }>();
  for (const inv of invoices) {
    if (statusFilter && inv.status !== statusFilter) continue;
    const prev = map.get(inv.currency) ?? { amount: 0, count: 0 };
    map.set(inv.currency, {
      amount: roundMoney(prev.amount + inv.total),
      count: prev.count + 1,
    });
  }
  return Array.from(map.entries()).map(([currency, data]) => ({
    currency,
    amount: data.amount,
    count: data.count,
  }));
}

export function downloadBackupJson(payload: AppBackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = toIsoDate(new Date());
  a.href = url;
  a.download = `invoice-generator-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateBackupPayload(raw: unknown): AppBackupPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.invoices) || !Array.isArray(obj.clients)) return null;
  if (!obj.sender || typeof obj.sender !== 'object') return null;

  const senderObj = obj.sender as Record<string, unknown>;
  const sender: SenderProfile = {
    name: typeof senderObj.name === 'string' ? senderObj.name : '',
    address: typeof senderObj.address === 'string' ? senderObj.address : '',
    email: typeof senderObj.email === 'string' ? senderObj.email : '',
    phone: typeof senderObj.phone === 'string' ? senderObj.phone : '',
    logoDataUrl:
      typeof senderObj.logoDataUrl === 'string' ? senderObj.logoDataUrl : null,
  };

  const clients = (obj.clients as unknown[])
    .filter((c): c is ClientRecord => !!c && typeof c === 'object' && 'id' in c && 'name' in c)
    .map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ''),
      company: String(c.company ?? ''),
      address: String(c.address ?? ''),
      email: String(c.email ?? ''),
      updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
    }));

  const invoices = (obj.invoices as unknown[]).filter(
    (inv): inv is InvoiceRecord =>
      !!inv &&
      typeof inv === 'object' &&
      'id' in inv &&
      'invoiceNumber' in inv &&
      Array.isArray((inv as InvoiceRecord).items)
  );

  const prefsRaw = (obj.preferences && typeof obj.preferences === 'object'
    ? obj.preferences
    : {}) as Record<string, unknown>;

  return {
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    sender,
    clients,
    invoices,
    preferences: {
      template:
        prefsRaw.template === TemplateId.CLASSIC ||
        prefsRaw.template === TemplateId.MODERN ||
        prefsRaw.template === TemplateId.ELEGANT
          ? prefsRaw.template
          : TemplateId.ELEGANT,
      accentColor:
        typeof prefsRaw.accentColor === 'string'
          ? prefsRaw.accentColor
          : ACCENT_SWATCHES[0].hex,
      payment:
        prefsRaw.payment && typeof prefsRaw.payment === 'object'
          ? ({
              ...DEFAULT_PAYMENT,
              ...(prefsRaw.payment as Partial<PaymentDetails>),
            } as PaymentDetails)
          : JSON.parse(JSON.stringify(DEFAULT_PAYMENT)),
    },
  };
}
