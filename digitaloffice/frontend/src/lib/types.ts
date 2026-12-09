export interface User {
  id: number;
  email?: string;
  displayName?: string;
  avatarUrl?: string;
}

export interface Business {
  id: number;
  name: string;
  legalName?: string;
  gstin?: string;
  stateCode?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  pincode?: string;
  phone?: string;
  email?: string;
  invoicePrefix?: string;
  bankDetails?: string;
}

export interface Customer {
  id: number;
  name: string;
  gstin?: string;
  phone?: string;
  email?: string;
  billingAddress?: string;
  stateCode?: string;
}

export interface Product {
  id: number;
  name: string;
  sku?: string;
  barcode?: string;
  hsnSac?: string;
  unit: string;
  salePrice: number;
  purchasePrice: number;
  taxRate: number;
  lowStockThreshold: number;
  service: boolean;
  active: boolean;
}

export interface ProductView {
  product: Product;
  stock: number;
  lowStock: boolean;
}

export interface StockMovement {
  id: number;
  productId: number;
  movementType: 'OPENING' | 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  referenceType?: string;
  note?: string;
  movementDate: string;
  createdAt: string;
}

export interface InvoiceItem {
  id?: number;
  productId?: number;
  lineNo?: number;
  description: string;
  hsnSac?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  discount?: number;
  taxableValue?: number;
  taxRate: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  lineTotal?: number;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  invoiceType: 'TAX_INVOICE' | 'CREDIT_NOTE';
  originalInvoiceId?: number;
  invoiceDate: string;
  dueDate?: string;
  placeOfSupplyStateCode: string;
  supplyType: 'INTRA' | 'INTER';
  customerId?: number;
  customerName: string;
  customerGstin?: string;
  customerAddress?: string;
  subtotal: number;
  discountTotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
  amountPaid: number;
  paymentStatus: string;
  status: 'ISSUED' | 'CANCELLED';
  notes?: string;
  items: InvoiceItem[];
}

export interface InvoiceSummary {
  id: number;
  invoiceNumber: string;
  invoiceType: string;
  invoiceDate: string;
  customerName: string;
  grandTotal: number;
  amountPaid: number;
  paymentStatus: string;
  status: string;
}

export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'CHEQUE' | 'OTHER';
export const PAYMENT_MODES: PaymentMode[] = ['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE', 'OTHER'];

export interface Sale {
  id: number;
  saleDate: string;
  amount: number;
  paymentMode: PaymentMode;
  description?: string;
}

export interface Expense {
  id: number;
  expenseDate: string;
  amount: number;
  paymentMode: PaymentMode;
  category: string;
  description?: string;
}

export interface FinanceSummary {
  from: string;
  to: string;
  totalSales: number;
  cashSales: number;
  digitalSales: number;
  totalExpenses: number;
  profit: number;
  expensesByCategory: Record<string, number>;
  daily: { date: string; sales: number; expenses: number; net: number }[];
}

export interface Plan {
  code: string;
  name: string;
  description?: string;
  pricePaise: number;
  billingPeriod: string;
  features: { code: string; name: string; limit?: number; display?: string }[];
}
