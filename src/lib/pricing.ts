import { ColorMode, FileCategory, ShopPricing } from '../types';

export interface PriceBreakdown {
  unitPrice: number;
  effectiveSheets: number;
  printingCost: number;
  bindingCost: number;
  totalPrice: number;
  description: string;
}

export function calculateOrderPrice(params: {
  pricing: ShopPricing;
  pagesCount: number;
  copies: number;
  colorMode: ColorMode;
  duplex: boolean;
  binding: boolean;
}): PriceBreakdown {
  const pages = Math.max(1, Math.min(5000, Math.floor(params.pagesCount || 1)));
  const copies = Math.max(1, Math.min(500, Math.floor(params.copies || 1)));
  const { pricing, colorMode, duplex, binding } = params;

  let unitPrice = 0;
  let effectiveSheets = pages;

  if (colorMode === 'bw' && !duplex) {
    unitPrice = pricing.bwSingle;
    effectiveSheets = pages;
  } else if (colorMode === 'bw' && duplex) {
    unitPrice = pricing.bwDouble;
    effectiveSheets = Math.ceil(pages / 2);
  } else if (colorMode === 'color' && !duplex) {
    unitPrice = pricing.colorSingle;
    effectiveSheets = pages;
  } else {
    unitPrice = pricing.colorDouble;
    effectiveSheets = Math.ceil(pages / 2);
  }

  const printingCost = effectiveSheets * unitPrice * copies;
  const bindingCost = binding ? pricing.bindingFee * copies : 0;
  const totalPrice = Math.max(0, Math.round((printingCost + bindingCost) * 100) / 100);

  const modeLabel = colorMode === 'color' ? 'ملون' : 'أبيض وأسود';
  const sideLabel = duplex ? 'وجهين' : 'وجه واحد';
  const bindLabel = binding ? ' + غلاف تجليد' : '';

  return {
    unitPrice,
    effectiveSheets,
    printingCost,
    bindingCost,
    totalPrice,
    description: `${effectiveSheets} ورقة (${modeLabel}، ${sideLabel}) × ${copies} نسخة${bindLabel}`,
  };
}

export function detectFileCategory(fileName: string, mimeType = ''): FileCategory {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const mime = mimeType.toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['doc', 'docx', 'rtf', 'odt'].includes(ext) || mime.includes('word')) return 'word';
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext) || mime.includes('excel') || mime.includes('spreadsheet')) {
    return 'excel';
  }
  if (['ppt', 'pptx', 'odp'].includes(ext) || mime.includes('powerpoint') || mime.includes('presentation')) {
    return 'powerpoint';
  }
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'bmp'].includes(ext) || mime.startsWith('image/')) {
    return 'image';
  }
  return 'other';
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatPrice(amount: number, currency = 'د.ع'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `${num.toLocaleString('en-US')} ${currency}`;
}

export function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export function generateSafeId(prefix = 'ord'): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${random.slice(0, 24)}`;
}

export function parsePageRangeCount(rangeStr: string, maxPages: number): number | null {
  const trimmed = rangeStr.trim();
  if (!trimmed || trimmed === 'الكل' || trimmed.toLowerCase() === 'all') {
    return null;
  }
  const parts = trimmed.split(/[,،]+/);
  const seen = new Set<number>();
  for (const part of parts) {
    const clean = part.trim();
    if (!clean) continue;
    const match = clean.match(/^(\d+)\s*-\s*(\d+)$/);
    if (match) {
      let start = Math.max(1, parseInt(match[1], 10));
      let end = Math.min(maxPages, parseInt(match[2], 10));
      if (end < start) [start, end] = [end, start];
      for (let i = start; i <= end && seen.size < 5000; i++) {
        seen.add(i);
      }
    } else if (/^\d+$/.test(clean)) {
      const p = parseInt(clean, 10);
      if (p >= 1 && p <= maxPages) seen.add(p);
    }
  }
  return seen.size > 0 ? seen.size : null;
}

export function formatRelativeArabic(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `قبل ${diffMin} د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `قبل ${diffHr} س`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `قبل ${diffDay} يوم`;
  return new Date(iso).toLocaleDateString('ar-IQ', { month: 'short', day: 'numeric' });
}

export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return null;
  let normalized = digits.startsWith('+') ? digits.slice(1) : digits;
  if (normalized.startsWith('00')) normalized = normalized.slice(2);
  else if (normalized.startsWith('07') && normalized.length === 11) normalized = `964${normalized.slice(1)}`;
  else if (normalized.startsWith('05') && normalized.length === 10) normalized = `966${normalized.slice(1)}`;
  else if (normalized.startsWith('01') && normalized.length === 11) normalized = `20${normalized.slice(1)}`;
  else if (normalized.startsWith('0')) normalized = normalized.slice(1);
  if (normalized.length < 8) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
