export interface User {
  id: number;
  email?: string;
  displayName?: string;
  avatarUrl?: string;
  /** proved ownership of `email` (verification link or Google) */
  emailVerified?: boolean;
  /** signed in with a temporary password: must set a new one before using the app */
  mustChangePassword?: boolean;
  hasPassword?: boolean;
  hasGoogle?: boolean;
  /** user ID for password sign-in */
  loginId?: string;
}

export type LedgerType = 'INVOICE' | 'CREDIT_NOTE' | 'PAYMENT';

export interface LedgerLine {
  date: string;
  type: LedgerType;
  /** invoice / credit note id (for payments: the invoice paid) */
  documentId: number;
  reference: string;
  details?: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface CustomerLedger {
  customer: { id: number; name: string; gstin?: string; phone?: string; email?: string; billingAddress?: string; stateCode?: string };
  from: string;
  to: string;
  opening: number;
  totalDebit: number;
  totalCredit: number;
  closing: number;
  /** outstanding on open invoices today (independent of the period) */
  outstanding: number;
  lines: LedgerLine[];
}

export interface CustomerBalance { customerId: number; balance: number; openInvoices: number }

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
  logoDataUrl?: string;
  /** JSON string, see lib/docSettings.ts */
  documentSettings?: string;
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
  /** absent for users without financial permission */
  purchasePrice?: number | null;
  taxRate: number;
  lowStockThreshold: number;
  service: boolean;
  active: boolean;
  categoryId?: number;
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
  overrideReason?: string;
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
  /** % entered by the user (null on documents created before discounts were in %) */
  discountPercent?: number | null;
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
  /** Tax invoices: sum of credit notes issued against it. */
  creditedTotal?: number;
  creditStatus?: 'NONE' | 'PARTIAL' | 'FULL';
  /** Credit notes: reason entered by the user. */
  creditReason?: string;
  /** total - paid - credited (server-calculated). */
  outstanding?: number;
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
  creditedTotal?: number;
  creditStatus?: 'NONE' | 'PARTIAL' | 'FULL';
  outstanding?: number;
}

export interface CreditableLine {
  invoiceItemId: number;
  lineNo: number;
  description: string;
  unit?: string;
  quantity: number;
  creditedQuantity: number;
  remainingQuantity: number;
  unitPrice: number;
  taxRate: number;
  remainingTotal: number;
  stocked: boolean;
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

export interface ProductCategory {
  id: number;
  name: string;
}

export type QuotationStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'CONVERTED';

export interface Quotation {
  id: number;
  quotationNumber: string;
  quotationDate: string;
  validUntil?: string;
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
  status: QuotationStatus;
  convertedInvoiceId?: number;
  notes?: string;
  items: InvoiceItem[];
}

export interface QuotationSummary {
  id: number;
  quotationNumber: string;
  quotationDate: string;
  validUntil?: string;
  customerName: string;
  grandTotal: number;
  status: QuotationStatus;
  convertedInvoiceId?: number;
}

export interface Supplier {
  id: number;
  name: string;
  gstin?: string;
  phone?: string;
  email?: string;
  address?: string;
  stateCode?: string;
}

export interface SupplierView {
  supplier: Supplier;
  /** null when the user may not view financial data */
  totalPurchases: number | null;
  outstanding: number | null;
}

export interface PurchaseItem {
  id: number;
  productId?: number;
  description: string;
  hsnSac?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  discount?: number;
  discountPercent?: number | null;
  taxRate: number;
  taxableValue: number;
  taxAmount: number;
  lineTotal: number;
}

export interface Purchase {
  id: number;
  supplierId: number;
  supplierInvoiceNumber?: string;
  purchaseDate: string;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  grandTotal: number;
  amountPaid: number;
  paymentStatus: string;
  status: 'RECORDED' | 'CANCELLED';
  notes?: string;
  items: PurchaseItem[];
}

export interface PurchaseSummary {
  id: number;
  supplierId: number;
  supplierName: string;
  supplierInvoiceNumber?: string;
  purchaseDate: string;
  taxableTotal: number;
  taxTotal: number;
  grandTotal: number;
  amountPaid: number;
  paymentStatus: string;
  status: string;
}

export interface Employee {
  id: number;
  employeeCode?: string;
  name: string;
  phone?: string;
  email?: string;
  designation?: string;
  joiningDate?: string;
  monthlySalary: number;
  active: boolean;
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';

export interface MonthlyAttendanceRow {
  employeeId: number;
  employeeCode?: string;
  name: string;
  present: number;
  absent: number;
  leave: number;
  halfDay: number;
  unmarked: number;
  days: Record<string, AttendanceStatus>;
}

export interface SalaryRecord {
  id: number;
  employeeId: number;
  salaryMonth: string;
  baseSalary: number;
  daysInMonth: number;
  absentDays: number;
  payableDays: number;
  grossAmount: number;
  advances: number;
  deductions: number;
  netAmount: number;
  amountPaid: number;
  status: 'UNPAID' | 'PARTIAL' | 'PAID';
  notes?: string;
}

export interface SalaryView {
  record: SalaryRecord;
  employeeName: string;
  employeeCode?: string;
  designation?: string;
}

export interface Plan {
  code: string;
  name: string;
  description?: string;
  pricePaise: number;
  billingPeriod: string;
  features: { code: string; name: string; limit?: number; display?: string }[];
}
