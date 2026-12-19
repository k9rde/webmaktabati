import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ColorMode,
  FILE_TYPE_META,
  FileCategory,
  ORDER_STATUS_META,
  OrderStatus,
  PrintOrder,
  Shop,
} from '../types';
import {
  buildWhatsAppUrl,
  calculateOrderPrice,
  formatBytes,
  formatPrice,
  formatRelativeArabic,
} from '../lib/pricing';
import { getLocalFileBlob } from '../lib/localStore';
import {
  downloadOrderFileFromFirestoreChunks,
  isChunkedStoragePath,
} from '../lib/shopService';
import { OrderProgressSteps, PriceChip } from './GlassUI';

interface Props {
  shop: Shop;
  orders: PrintOrder[];
  loading: boolean;
  isOnline: boolean;
  isGuest: boolean;
  onAdvanceStatus: (order: PrintOrder, next: OrderStatus) => Promise<void>;
  onAddWalkinOrder: (input: {
    studentName: string;
    studentPhone: string;
    fileName: string;
    fileType: FileCategory;
    pagesCount: number;
    pageRange: string;
    copies: number;
    colorMode: ColorMode;
    duplex: boolean;
    binding: boolean;
    notes: string;
    totalPrice: number;
  }) => Promise<void>;
  onResetOrders: () => Promise<void>;
  onDeleteOrder: (order: PrintOrder) => Promise<void>;
  onTapSound: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

type FilterKey = 'all' | OrderStatus;

function FileIcon({ type }: { type: FileCategory }) {
  const cls = `h-4 w-4 shrink-0 ${FILE_TYPE_META[type].colorClass}`;
  switch (type) {
    case 'excel':
      return <FileSpreadsheet className={cls} />;
    case 'powerpoint':
      return <Presentation className={cls} />;
    case 'image':
      return <ImageIcon className={cls} />;
    default:
      return <FileText className={cls} />;
  }
}

export const OrdersTab: React.FC<Props> = ({
  shop,
  orders,
  loading,
  isOnline,
  isGuest,
  onAdvanceStatus,
  onAddWalkinOrder,
  onResetOrders,
  onDeleteOrder,
  onTapSound,
  onNotify,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showWalkinModal, setShowWalkinModal] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PrintOrder | null>(null);
  const [deletingSingle, setDeletingSingle] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<PrintOrder | null>(null);

  React.useEffect(() => {
    const onAfterPrint = () => setPrintOrder(null);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  // Walk-in form state
  const [wName, setWName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wFile, setWFile] = useState('طلب حضوري');
  const [wType, setWType] = useState<FileCategory>('pdf');
  const [wPages, setWPages] = useState(1);
  const [wRange, setWRange] = useState('الكل');
  const [wCopies, setWCopies] = useState(1);
  const [wColor, setWColor] = useState<ColorMode>('bw');
  const [wDuplex, setWDuplex] = useState(false);
  const [wBinding, setWBinding] = useState(false);
  const [wNotes, setWNotes] = useState('');
  const [submittingWalkin, setSubmittingWalkin] = useState(false);

  const walkinPrice = useMemo(
    () =>
      calculateOrderPrice({
        pricing: shop.pricing,
        pagesCount: wPages,
        copies: wCopies,
        colorMode: wColor,
        duplex: wDuplex,
        binding: wBinding,
      }),
    [shop.pricing, wPages, wCopies, wColor, wDuplex, wBinding]
  );

  const filteredOrders = useMemo(() => {
    const base = filter === 'all' ? orders : orders.filter((o) => o.status === filter);
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) return base;
    return base.filter(
      (o) =>
        String(o.orderNumber).includes(q) ||
        o.studentName.toLowerCase().includes(q) ||
        o.studentPhone.toLowerCase().includes(q) ||
        o.fileName.toLowerCase().includes(q)
    );
  }, [orders, filter, searchQuery]);

  const counts = useMemo(() => {
    const map: Record<FilterKey, number> = {
      all: orders.length,
      received: 0,
      printing: 0,
      ready: 0,
      picked_up: 0,
    };
    orders.forEach((o) => {
      map[o.status] = (map[o.status] || 0) + 1;
    });
    return map;
  }, [orders]);

  const handlePrint = (order: PrintOrder) => {
    onTapSound();
    setPrintOrder(order);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handleOpenFile = async (order: PrintOrder) => {
    onTapSound();
    if (order.fileUrl) {
      const a = document.createElement('a');
      a.href = order.fileUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = order.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    if (isChunkedStoragePath(order.storagePath)) {
      setDownloadingId(order.id);
      try {
        const { blob, fileName } = await downloadOrderFileFromFirestoreChunks(
          shop.slug,
          order.id,
          shop.ownerId,
          order.fileName,
          order.storagePath
        );
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
        onNotify('تم تنزيل الملف بنجاح.');
      } catch {
        onNotify('تعذّر تحميل الملف من الخادم، قد يكون محذوفاً أو الاتصال غير مستقر.', 'error');
      } finally {
        setDownloadingId(null);
      }
      return;
    }
    if (order.localFileKey) {
      const blob = await getLocalFileBlob(order.localFileKey);
      if (blob) {
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = order.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
        return;
      }
    }
    onNotify('هذا الطلب لا يحتوي على ملف مرفق للتنزيل.', 'info');
  };

  const handleAdvance = async (order: PrintOrder) => {
    const next = ORDER_STATUS_META[order.status].next;
    if (!next) return;
    setBusyId(order.id);
    try {
      await onAdvanceStatus(order, next);
    } finally {
      setBusyId(null);
    }
  };

  const handleWalkinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingWalkin(true);
    try {
      await onAddWalkinOrder({
        studentName: wName.trim() || 'عميل حضوري',
        studentPhone: wPhone.trim(),
        fileName: wFile.trim() || 'طلب حضوري',
        fileType: wType,
        pagesCount: Math.max(1, wPages),
        pageRange: wRange.trim() || 'الكل',
        copies: Math.max(1, wCopies),
        colorMode: wColor,
        duplex: wDuplex,
        binding: wBinding,
        notes: wNotes.trim(),
        totalPrice: walkinPrice.totalPrice,
      });
      setShowWalkinModal(false);
      setWName('');
      setWPhone('');
      setWFile('طلب حضوري');
      setWPages(1);
      setWCopies(1);
      setWNotes('');
      setWDuplex(false);
      setWBinding(false);
      setWColor('bw');
    } finally {
      setSubmittingWalkin(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      await onResetOrders();
      setShowResetConfirm(false);
    } finally {
      setResetting(false);
    }
  };

  const filters: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'received', label: 'وصل الملف' },
    { key: 'printing', label: 'على الماكينة' },
    { key: 'ready', label: 'جاهز للاستلام' },
    { key: 'picked_up', label: 'تم الاستلام' },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-white whitespace-nowrap">الطلبات</h2>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border whitespace-nowrap ${
              isOnline
                ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300'
                : 'bg-amber-500/12 border-amber-400/30 text-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {isGuest ? 'محلي' : isOnline ? 'متصل لحظياً' : 'غير متصل'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onTapSound();
              setShowWalkinModal(true);
            }}
            className="btn-glass-primary rounded-2xl px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5 min-h-[42px] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>طلب</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onTapSound();
              setShowResetConfirm(true);
            }}
            className="btn-glass-secondary rounded-2xl px-3 py-2.5 text-xs inline-flex items-center gap-1.5 min-h-[42px] text-rose-200 hover:border-rose-400/40 whitespace-nowrap cursor-pointer"
            title="تصفير الطلبات وإعادة التسلسل إلى #1"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">تصفير الطلبات وإعادة التسلسل</span>
            <span className="sm:hidden">تصفير</span>
          </button>
        </div>
      </div>

      {/* Horizontal Glass Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {filters.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                onTapSound();
                setFilter(f.key);
              }}
              className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold border transition-all min-h-[40px] whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D] border-white/40 shadow-[0_6px_18px_-6px_rgba(56,189,248,0.55)]'
                  : 'glass-surface-soft text-slate-200 hover:border-sky-300/30'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`tabular-nums text-[11px] font-bold ${
                  active ? 'text-[#04101D]/80' : 'text-sky-300'
                }`}
              >
                {counts[f.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Search Bar */}
      {orders.length > 0 && (
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث برقم الطلب (#1)، اسم الطالب، الهاتف، أو اسم الملف..."
            className="input-glass w-full rounded-2xl pr-10 pl-9 py-2.5 text-xs sm:text-sm min-h-[44px]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="مسح البحث"
              onClick={() => setSearchQuery('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Orders List / Loading / Empty */}
      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-surface rounded-[24px] p-5 h-56 glass-shimmer" />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="glass-surface rounded-[28px] p-8 sm:p-10 text-center animate-glass-in">
          <div className="mx-auto mb-4 h-16 w-16 rounded-2xl bg-sky-400/12 border border-sky-300/25 flex items-center justify-center text-sky-300">
            <Printer className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-white mb-2">
            {filter === 'all' ? 'لا توجد طلبات حتى الآن' : 'لا توجد طلبات بهذه الحالة'}
          </h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto mb-5 leading-relaxed">
            {filter === 'all'
              ? 'شارك باركود المكتبة مع الطلاب لاستقبال الطلبات لحظياً، أو أضف طلباً حضورياً يدوياً.'
              : 'جرّب اختيار حالة أخرى من شريط الفلاتر أعلاه.'}
          </p>
          {filter === 'all' && (
            <button
              type="button"
              onClick={() => setShowWalkinModal(true)}
              className="btn-glass-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm min-h-[46px] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              إضافة أول طلب حضوري
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isDone = !meta.next;
            return (
              <article
                key={order.id}
                className="glass-surface rounded-[24px] p-4 sm:p-5 flex flex-col gap-4 animate-glass-in"
              >
                {/* Card Header: Order number + Student + Price chip */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-sky-400/20 to-teal-400/20 border border-sky-300/35 flex items-center justify-center shrink-0">
                      <span className="text-base font-extrabold text-sky-200 tabular-nums ltr-isolate">
                        #{order.orderNumber}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white truncate">
                          {order.studentName}
                        </h3>
                        {order.source === 'walkin' && (
                          <span className="text-[11px] font-medium text-teal-300">· حضوري</span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                        {order.studentPhone && (
                          <span className="inline-flex items-center gap-1 ltr-isolate">
                            <Phone className="h-3 w-3 text-slate-400" />
                            {order.studentPhone}
                          </span>
                        )}
                        {order.studentPhone && <span aria-hidden="true">·</span>}
                        <span>{formatRelativeArabic(order.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <PriceChip amount={order.totalPrice} currency={shop.currency} size="sm" />
                </div>

                {/* File info row */}
                <div className="glass-surface-soft rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileIcon type={order.fileType} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{order.fileName}</p>
                      <p className="text-[11px] text-slate-400">
                        <span className={FILE_TYPE_META[order.fileType].colorClass}>
                          {FILE_TYPE_META[order.fileType].label}
                        </span>
                        {order.fileSize > 0 && (
                          <>
                            <span className="mx-1.5">·</span>
                            <span className="ltr-isolate">{formatBytes(order.fileSize)}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  {(order.fileUrl || order.localFileKey || isChunkedStoragePath(order.storagePath)) && (
                    <button
                      type="button"
                      disabled={downloadingId === order.id}
                      onClick={() => handleOpenFile(order)}
                      className="btn-glass-secondary rounded-xl px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 min-h-[36px] cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5 text-sky-300" />
                      {downloadingId === order.id ? 'جاري...' : 'تنزيل'}
                    </button>
                  )}
                </div>

                {/* Print specs line (unboxed clean metadata) */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Layers className="h-3.5 w-3.5 text-sky-300" />
                    {order.pagesCount} صفحة
                    {order.pageRange && order.pageRange !== 'الكل' ? ` (${order.pageRange})` : ''}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Palette className="h-3.5 w-3.5 text-teal-300" />
                    {order.colorMode === 'color' ? 'ملون' : 'أبيض وأسود'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{order.duplex ? 'وجهين' : 'وجه واحد'}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                    {order.copies} نسخة
                  </span>
                  {order.binding && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <BookOpen className="h-3.5 w-3.5" />
                        مع غلاف تجليد
                      </span>
                    </>
                  )}
                </div>

                {/* Notes */}
                {order.notes && (
                  <p className="text-xs text-slate-300 bg-white/[0.04] rounded-xl px-3 py-2 leading-relaxed">
                    ملاحظة: {order.notes}
                  </p>
                )}

                {/* 4-Step Progress Tracker */}
                <div className="pt-1">
                  <OrderProgressSteps status={order.status} compact />
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2 pt-1 mt-auto">
                  <button
                    type="button"
                    disabled={isDone || busyId === order.id}
                    onClick={() => handleAdvance(order)}
                    className={`flex-1 rounded-2xl py-2.5 px-4 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer ${
                      isDone
                        ? 'glass-surface-soft text-emerald-300 cursor-default'
                        : 'btn-glass-primary'
                    }`}
                  >
                    <span>{busyId === order.id ? 'جاري التحديث...' : meta.nextLabel}</span>
                    {!isDone && <ArrowLeft className="h-4 w-4" />}
                  </button>

                  {order.studentPhone && (() => {
                    const waUrl = buildWhatsAppUrl(
                      order.studentPhone,
                      order.status === 'ready'
                        ? `مرحباً ${order.studentName}، طلبك رقم #${order.orderNumber} في ${shop.name} جاهز للاستلام الآن ✅\nالمبلغ: ${formatPrice(order.totalPrice, shop.currency)}`
                        : `مرحباً ${order.studentName}، بخصوص طلبك رقم #${order.orderNumber} في ${shop.name} (${ORDER_STATUS_META[order.status].label}).`
                    );
                    return waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={onTapSound}
                        aria-label="مراسلة الطالب عبر واتساب"
                        className="rounded-2xl px-3 py-2.5 min-h-[44px] inline-flex items-center justify-center border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition-colors shrink-0"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    ) : null;
                  })()}

                  <button
                    type="button"
                    onClick={() => handlePrint(order)}
                    className="btn-glass-secondary rounded-2xl px-3 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 min-h-[44px] shrink-0 cursor-pointer"
                    aria-label="طباعة الطلب"
                  >
                    <Printer className="h-4 w-4 text-sky-300" />
                    <span className="hidden sm:inline">طباعة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onTapSound();
                      setDeleteTarget(order);
                    }}
                    className="btn-glass-secondary rounded-2xl px-2.5 py-2.5 min-h-[44px] inline-flex items-center justify-center text-rose-300 hover:border-rose-400/40 shrink-0 cursor-pointer"
                    aria-label="حذف الطلب"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Printable AirPrint Ticket (visible only during window.print()) */}
      {printOrder && (
        <div className="print-only print-ticket" dir="rtl">
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{shop.name}</h1>
            {shop.location && <p style={{ fontSize: 13, color: '#475569' }}>{shop.location}</p>}
            {shop.phone && <p style={{ fontSize: 13, color: '#475569' }}>{shop.phone}</p>}
          </div>
          <hr style={{ borderColor: '#cbd5e1', margin: '14px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>طلب #{printOrder.orderNumber}</h2>
            <span style={{ fontSize: 20, fontWeight: 700 }}>
              {formatPrice(printOrder.totalPrice, shop.currency)}
            </span>
          </div>
          <div style={{ marginTop: 14, fontSize: 14, lineHeight: 1.9 }}>
            <p><strong>الطالب:</strong> {printOrder.studentName}</p>
            {printOrder.studentPhone && <p><strong>الهاتف:</strong> {printOrder.studentPhone}</p>}
            <p><strong>الملف:</strong> {printOrder.fileName}</p>
            <p>
              <strong>المواصفات:</strong> {printOrder.pagesCount} صفحة ({printOrder.pageRange || 'الكل'}) ·{' '}
              {printOrder.colorMode === 'color' ? 'ملون' : 'أبيض وأسود'} ·{' '}
              {printOrder.duplex ? 'وجهين' : 'وجه واحد'} · {printOrder.copies} نسخة
              {printOrder.binding ? ' · مع غلاف تجليد' : ''}
            </p>
            <p>
              <strong>الطابعة المقترحة:</strong>{' '}
              {printOrder.colorMode === 'color' ? shop.printers.colorName : shop.printers.bwName}
            </p>
            {printOrder.notes && <p><strong>ملاحظات:</strong> {printOrder.notes}</p>}
          </div>
        </div>
      )}

      {/* Manual Walk-in Order Modal */}
      {showWalkinModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 no-print"
          onClick={() => setShowWalkinModal(false)}
        >
          <div
            className="glass-surface-elevated w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-[28px] p-4 sm:p-6 pb-safe animate-glass-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white inline-flex items-center gap-2">
                <User className="h-5 w-5 text-sky-300" />
                إضافة طلب حضوري جديد
              </h3>
              <button
                type="button"
                onClick={() => setShowWalkinModal(false)}
                aria-label="إغلاق"
                className="h-10 w-10 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleWalkinSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">اسم الطالب</label>
                  <input
                    type="text"
                    value={wName}
                    onChange={(e) => setWName(e.target.value)}
                    placeholder="عميل حضوري"
                    maxLength={80}
                    className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">رقم الهاتف (اختياري)</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={wPhone}
                    onChange={(e) => setWPhone(e.target.value)}
                    placeholder="0770..."
                    maxLength={30}
                    className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[44px] text-right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300 mb-1">اسم الملف أو الملزمة</label>
                  <input
                    type="text"
                    value={wFile}
                    onChange={(e) => setWFile(e.target.value)}
                    maxLength={180}
                    className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">النوع</label>
                  <select
                    value={wType}
                    onChange={(e) => setWType(e.target.value as FileCategory)}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm min-h-[44px]"
                  >
                    <option value="pdf" className="bg-[#091B2C]">PDF</option>
                    <option value="word" className="bg-[#091B2C]">Word</option>
                    <option value="excel" className="bg-[#091B2C]">Excel</option>
                    <option value="powerpoint" className="bg-[#091B2C]">PowerPoint</option>
                    <option value="image" className="bg-[#091B2C]">صورة</option>
                    <option value="other" className="bg-[#091B2C]">ملف</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">عدد الصفحات</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={wPages}
                    onChange={(e) => setWPages(Math.max(1, Number(e.target.value) || 1))}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm tabular-nums min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">عدد النسخ</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={wCopies}
                    onChange={(e) => setWCopies(Math.max(1, Number(e.target.value) || 1))}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm tabular-nums min-h-[44px]"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs text-slate-300 mb-1">النطاق</label>
                  <input
                    type="text"
                    value={wRange}
                    onChange={(e) => setWRange(e.target.value)}
                    placeholder="الكل"
                    maxLength={60}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setWColor('bw')}
                  className={`rounded-2xl py-2.5 text-xs font-bold border min-h-[44px] cursor-pointer ${
                    wColor === 'bw'
                      ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D] border-white/40'
                      : 'glass-surface-soft text-slate-200'
                  }`}
                >
                  عادي (أبيض وأسود)
                </button>
                <button
                  type="button"
                  onClick={() => setWColor('color')}
                  className={`rounded-2xl py-2.5 text-xs font-bold border min-h-[44px] cursor-pointer ${
                    wColor === 'color'
                      ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D] border-white/40'
                      : 'glass-surface-soft text-slate-200'
                  }`}
                >
                  ملون
                </button>
                <button
                  type="button"
                  onClick={() => setWDuplex(false)}
                  className={`rounded-2xl py-2.5 text-xs font-bold border min-h-[44px] cursor-pointer ${
                    !wDuplex
                      ? 'bg-sky-400/20 text-sky-100 border-sky-300/50'
                      : 'glass-surface-soft text-slate-300'
                  }`}
                >
                  وجه واحد
                </button>
                <button
                  type="button"
                  onClick={() => setWDuplex(true)}
                  className={`rounded-2xl py-2.5 text-xs font-bold border min-h-[44px] cursor-pointer ${
                    wDuplex
                      ? 'bg-sky-400/20 text-sky-100 border-sky-300/50'
                      : 'glass-surface-soft text-slate-300'
                  }`}
                >
                  وجهين
                </button>
              </div>

              <button
                type="button"
                onClick={() => setWBinding((v) => !v)}
                className={`w-full rounded-2xl py-2.5 px-4 text-xs font-bold border flex items-center justify-between min-h-[44px] cursor-pointer ${
                  wBinding
                    ? 'bg-amber-400/18 text-amber-200 border-amber-300/45'
                    : 'glass-surface-soft text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-4 w-4" />
                  مع غلاف تجليد
                </span>
                <span className="tabular-nums ltr-isolate">
                  +{formatPrice(shop.pricing.bindingFee, shop.currency)}
                </span>
              </button>

              <textarea
                rows={2}
                value={wNotes}
                onChange={(e) => setWNotes(e.target.value)}
                placeholder="ملاحظات إضافية (اختياري)"
                maxLength={500}
                className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm resize-none"
              />

              <div className="glass-surface-soft rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-300">{walkinPrice.description}</span>
                <PriceChip amount={walkinPrice.totalPrice} currency={shop.currency} size="md" />
              </div>

              <button
                type="submit"
                disabled={submittingWalkin}
                className="btn-glass-primary w-full rounded-2xl py-3.5 text-sm min-h-[50px] cursor-pointer"
              >
                {submittingWalkin ? 'جاري إضافة الطلب...' : 'حفظ الطلب وإصدار الرقم التسلسلي'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 no-print"
          onClick={() => setShowResetConfirm(false)}
        >
          <div
            className="glass-surface-elevated w-full max-w-sm rounded-[28px] p-6 text-center animate-glass-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-300">
              <Trash2 className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">تصفير الطلبات وإعادة التسلسل</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              سيتم حذف جميع الطلبات الحالية ({orders.length}) وإعادة عدّاد الأرقام التسلسلية للبدء من{' '}
              <strong className="text-sky-300 ltr-isolate">#1</strong>. هل أنت متأكد؟
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="flex-1 rounded-2xl py-3 px-4 text-sm font-bold bg-rose-500 hover:bg-rose-400 text-white min-h-[46px] cursor-pointer transition-colors"
              >
                {resetting ? 'جاري التصفير...' : 'نعم، تصفير الكل'}
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="btn-glass-secondary rounded-2xl py-3 px-5 text-sm min-h-[46px] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Single Order Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 no-print"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="glass-surface-elevated w-full max-w-sm rounded-[28px] p-6 text-center animate-glass-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-300">
              <Trash2 className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              حذف الطلب <span className="ltr-isolate">#{deleteTarget.orderNumber}</span>؟
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              سيتم حذف طلب <strong>{deleteTarget.studentName}</strong> نهائياً مع إبقاء تسلسل بقية الطلبات كما هو.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={deletingSingle}
                onClick={async () => {
                  setDeletingSingle(true);
                  try {
                    await onDeleteOrder(deleteTarget);
                    setDeleteTarget(null);
                  } finally {
                    setDeletingSingle(false);
                  }
                }}
                className="flex-1 rounded-2xl py-3 px-4 text-sm font-bold bg-rose-500 hover:bg-rose-400 text-white min-h-[46px] cursor-pointer transition-colors"
              >
                {deletingSingle ? 'جاري الحذف...' : 'نعم، حذف'}
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-glass-secondary rounded-2xl py-3 px-5 text-sm min-h-[46px] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
