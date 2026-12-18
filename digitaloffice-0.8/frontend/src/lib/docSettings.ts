import type { Business } from './types';

/** Invoice / quotation / purchase layout options, stored per business (Business Profile -> Document layout). */
export interface DocSettings {
  /** Shared invoice/receipt print format for POS and regular invoices. */
  printFormat: 'A4' | 'THERMAL';
  /** Where the logo sits in the header. 'none' hides it. */
  logoPosition: 'left' | 'right' | 'center' | 'none';
  logoSize: 'small' | 'medium' | 'large';
  /** Company name/address alignment in the header (ignored when the logo is centred: everything centres). */
  headerAlign: 'left' | 'center' | 'right';
  accentColor: string;
  fontSize: 'small' | 'normal' | 'large';
  paperSize: 'A4' | 'Letter';
  /** Extra header line, e.g. a tagline or "Authorised dealer of ..." */
  headerNote: string;
  showGstin: boolean;
  showContact: boolean;
  showBankDetails: boolean;
  showHsn: boolean;
  showSignature: boolean;
  /** Text above the signature line. Empty = "For <business name>". */
  signatureLabel: string;
  /** Default terms printed in the footer of invoices (quotations print their own notes). */
  terms: string;
  /** Small centred text at the very bottom, e.g. "Thank you for your business!" */
  footerNote: string;
  showAmountInWords: boolean;
}

export const DEFAULT_DOC_SETTINGS: DocSettings = {
  printFormat: 'A4',
  logoPosition: 'left',
  logoSize: 'medium',
  headerAlign: 'left',
  accentColor: '#4f46e5',
  fontSize: 'normal',
  paperSize: 'A4',
  headerNote: '',
  showGstin: true,
  showContact: true,
  showBankDetails: true,
  showHsn: true,
  showSignature: true,
  signatureLabel: '',
  terms: '',
  footerNote: 'This is a computer-generated document.',
  showAmountInWords: true,
};

export function docSettingsOf(b: Business | null | undefined): DocSettings {
  if (!b?.documentSettings) return DEFAULT_DOC_SETTINGS;
  try {
    return { ...DEFAULT_DOC_SETTINGS, ...(JSON.parse(b.documentSettings) as Partial<DocSettings>) };
  } catch {
    return DEFAULT_DOC_SETTINGS;
  }
}

// ---------------- Amount in words (Indian numbering) ----------------

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', r ? twoDigits(r) : ''].filter(Boolean).join(' ');
}

/** 4990 -> "Rupees Four Thousand Nine Hundred Ninety Only"; 12.5 -> "... Twelve and Fifty Paise Only" */
export function amountInWords(amount: number): string {
  const abs = Math.abs(Math.round(amount * 100)) / 100;
  let rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(rupees / 10000000); rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000); rupees %= 100000;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(`${crore >= 100 ? threeDigits(crore) : twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rupees) parts.push(threeDigits(rupees));
  const words = parts.join(' ');
  return `Rupees ${words || 'Zero'}${paise ? ` and ${twoDigits(paise)} Paise` : ''} Only`;
}
