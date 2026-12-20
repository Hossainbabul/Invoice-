export enum Currency {
  USD = 'USD',
  BDT = 'BDT',
  EUR = 'EUR',
  GBP = 'GBP',
}

export enum TemplateId {
  CLASSIC = 'classic',
  MODERN = 'modern',
  ELEGANT = 'elegant',
}

export enum PaymentMethodId {
  BANK = 'bank',
  PAYONEER = 'payoneer',
  BKASH = 'bkash',
  PAYPAL = 'paypal',
}

export enum InvoiceStatus {
  UNPAID = 'unpaid',
  PAID = 'paid',
}

export enum DiscountType {
  FIXED = 'fixed',
  PERCENT = 'percent',
}

export type AppTab = 'create' | 'history' | 'clients';

export interface SenderProfile {
  name: string;
  address: string;
  email: string;
  phone: string;
  logoDataUrl: string | null;
}

export interface ClientInfo {
  name: string;
  company: string;
  address: string;
  email: string;
}

export interface ClientRecord extends ClientInfo {
  id: string;
  updatedAt: string;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface BankPaymentDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  routingOrSwift: string;
}

export interface PayoneerPaymentDetails {
  email: string;
}

export interface BkashPaymentDetails {
  number: string;
  accountType: 'Personal' | 'Merchant' | 'Agent';
}

export interface PaypalPaymentDetails {
  email: string;
}

export interface PaymentDetails {
  selected: PaymentMethodId;
  bank: BankPaymentDetails;
  payoneer: PayoneerPaymentDetails;
  bkash: BkashPaymentDetails;
  paypal: PaypalPaymentDetails;
}

export interface InvoiceDraft {
  id: string;
  invoiceNumber: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: Currency;
  client: ClientInfo;
  items: LineItem[];
  discountType: DiscountType;
  discountValue: number;
  taxPercent: number;
  payment: PaymentDetails;
  notes: string;
  template: TemplateId;
  accentColor: string;
}

export interface InvoiceRecord extends InvoiceDraft {
  sender: SenderProfile;
  status: InvoiceStatus;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  savedAt: string;
}

export interface AccentSwatch {
  id: string;
  label: string;
  hex: string;
  soft: string;
}

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  sender: SenderProfile;
  clients: ClientRecord[];
  invoices: InvoiceRecord[];
  preferences: {
    template: TemplateId;
    accentColor: string;
    payment: PaymentDetails;
  };
}
