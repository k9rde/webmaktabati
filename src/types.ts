export type OrderStatus = 'received' | 'printing' | 'ready' | 'picked_up';
export type FileCategory = 'pdf' | 'word' | 'excel' | 'powerpoint' | 'image' | 'other';
export type ColorMode = 'bw' | 'color';
export type OwnerTab = 'orders' | 'qr' | 'printers' | 'pricing' | 'settings';
export type AuthMode = 'signed_out' | 'guest' | 'firebase';

export interface ShopPricing {
  bwSingle: number;
  bwDouble: number;
  colorSingle: number;
  colorDouble: number;
  bindingFee: number;
}

export interface ShopPrinters {
  bwName: string;
  bwNote: string;
  colorName: string;
  colorNote: string;
}

export interface Shop {
  slug: string;
  ownerId: string;
  name: string;
  phone: string;
  location: string;
  logoUrl: string;
  workingHours: string;
  isOpen: boolean;
  currency: string;
  nextOrderSeq: number;
  pricing: ShopPricing;
  printers: ShopPrinters;
  createdAt: string;
  updatedAt: string;
}

export interface PrintOrder {
  id: string;
  shopSlug: string;
  ownerId: string;
  trackingId: string;
  orderNumber: number;
  source: 'customer' | 'walkin';
  studentName: string;
  studentPhone: string;
  fileName: string;
  fileType: FileCategory;
  fileSize: number;
  fileUrl: string;
  storagePath: string;
  localFileKey?: string;
  pagesCount: number;
  pageRange: string;
  copies: number;
  colorMode: ColorMode;
  duplex: boolean;
  binding: boolean;
  notes: string;
  totalPrice: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface OrderTracking {
  trackingId: string;
  orderId: string;
  shopSlug: string;
  ownerId: string;
  orderNumber: number;
  status: OrderStatus;
  totalPrice: number;
  pagesCount: number;
  copies: number;
  colorMode: ColorMode;
  duplex: boolean;
  binding: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppPreferences {
  glassOpacity: number; // 0.35 - 0.88
  soundEnabled: boolean;
  newOrderAlertEnabled: boolean;
  hapticsEnabled: boolean;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; shortLabel: string; step: number; next: OrderStatus | null; nextLabel: string }
> = {
  received: {
    label: 'وصل الطلب',
    shortLabel: 'وصل الطلب',
    step: 1,
    next: 'printing',
    nextLabel: 'تم فتح الملف',
  },
  printing: {
    label: 'تم فتح الملف',
    shortLabel: 'فتح الملف',
    step: 2,
    next: 'ready',
    nextLabel: 'تمت الطباعة',
  },
  ready: {
    label: 'تمت الطباعة',
    shortLabel: 'تمت الطباعة',
    step: 3,
    next: 'picked_up',
    nextLabel: 'تم الاستلام',
  },
  picked_up: {
    label: 'تم الاستلام',
    shortLabel: 'تم الاستلام',
    step: 4,
    next: null,
    nextLabel: 'مكتمل',
  },
};

export const FILE_TYPE_META: Record<FileCategory, { label: string; colorClass: string }> = {
  pdf: { label: 'PDF', colorClass: 'text-rose-300' },
  word: { label: 'Word', colorClass: 'text-sky-300' },
  excel: { label: 'Excel', colorClass: 'text-emerald-300' },
  powerpoint: { label: 'PowerPoint', colorClass: 'text-amber-300' },
  image: { label: 'صورة', colorClass: 'text-cyan-300' },
  other: { label: 'ملف', colorClass: 'text-slate-300' },
};

export const DEFAULT_PRICING: ShopPricing = {
  bwSingle: 100,
  bwDouble: 150,
  colorSingle: 250,
  colorDouble: 400,
  bindingFee: 1000,
};

export const DEFAULT_PRINTERS: ShopPrinters = {
  bwName: 'طابعة أبيض وأسود الأساسية',
  bwNote: 'A4 / ليزر سريع / وجه ووجهين',
  colorName: 'طابعة الألوان',
  colorNote: 'A4 / دقة عالية للتقارير والعروض',
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  glassOpacity: 0.62,
  soundEnabled: true,
  newOrderAlertEnabled: true,
  hapticsEnabled: true,
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB built-in in-site upload
export const CHUNK_RAW_BYTES = 550 * 1024; // ~550KB raw -> ~733KB base64 (safely under 1MiB doc limit)
export const MAX_FILE_CHUNKS = 20;
export const CHUNK_STORAGE_PREFIX = 'firestore_chunks:';
