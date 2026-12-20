import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageCircle,
  Palette,
  Phone,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  Search,
  Share2,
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
import { RenderedPdfPage, renderPdfPagesToImages } from '../lib/pdfUtils';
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
  const [previewFile, setPreviewFile] = useState<{
    order: PrintOrder;
    url: string;
    blob: Blob | null;
    fileName: string;
    contentType: string;
    isObjectUrl: boolean;
  } | null>(null);
  const [pdfPages, setPdfPages] = useState<RenderedPdfPage[]>([]);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [pdfTruncated, setPdfTruncated] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{ done: number; total: number } | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [sendingToPrint, setSendingToPrint] = useState(false);
  const [printPageUrls, setPrintPageUrls] = useState<string[]>([]);
  const pdfAbortRef = React.useRef<AbortController | null>(null);
  const printCleanupTimerRef = React.useRef<number | null>(null);

  const cleanupPrintPortal = React.useCallback(() => {
    document.body.classList.remove('printing-file');
    setPrintPageUrls([]);
    if (printCleanupTimerRef.current) {
      window.clearTimeout(printCleanupTimerRef.current);
      printCleanupTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    window.addEventListener('afterprint', cleanupPrintPortal);
    return () => {
      window.removeEventListener('afterprint', cleanupPrintPortal);
      cleanupPrintPortal();
    };
  }, [cleanupPrintPortal]);

  const activeObjectUrlRef = React.useRef<string | null>(null);

  const isPreviewOpen = previewFile !== null;
  React.useEffect(() => {
    if (!isPreviewOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isPreviewOpen]);

  // Only abort PDF work and revoke blob URL on actual component unmount
  React.useEffect(() => {
    return () => {
      pdfAbortRef.current?.abort();
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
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

  const closePreview = () => {
    pdfAbortRef.current?.abort();
    pdfAbortRef.current = null;
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    setPdfPages([]);
    setPdfTotalPages(0);
    setPdfTruncated(false);
    setPdfLoading(false);
    setPdfProgress(null);
    setPdfError(false);
    setPreviewFile(null);
  };

  const waitForImagesAndPrint = async (urls: string[]) => {
    // Pre-decode every printable page image so Android Chrome / AirPrint preview renders crisp full pages
    await Promise.all(
      urls.map(
        (src) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              if (typeof img.decode === 'function') {
                img.decode().catch(() => {}).finally(resolve);
              } else {
                resolve();
              }
            };
            img.onerror = () => resolve();
            img.src = src;
          })
      )
    );

    setPrintPageUrls(urls);
    document.body.classList.add('printing-file');

    // Wait two animation frames so the body portal DOM is painted before print preview snapshots it
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    if (printCleanupTimerRef.current) {
      window.clearTimeout(printCleanupTimerRef.current);
    }
    // Safety cleanup in case afterprint does not fire on some mobile WebViews
    printCleanupTimerRef.current = window.setTimeout(cleanupPrintPortal, 60000);

    window.print();
  };

  const loadPdfPreview = async (source: Blob | ArrayBuffer) => {
    pdfAbortRef.current?.abort();
    const controller = new AbortController();
    pdfAbortRef.current = controller;

    setPdfPages([]);
    setPdfTotalPages(0);
    setPdfTruncated(false);
    setPdfError(false);
    setPdfLoading(true);
    setPdfProgress(null);

    try {
      const rendered = await renderPdfPagesToImages(source, {
        targetWidth: 1600,
        maxPages: 40,
        quality: 0.9,
        signal: controller.signal,
        onProgress: (done, total) => {
          if (!controller.signal.aborted) {
            setPdfProgress({ done, total });
          }
        },
      });
      if (!controller.signal.aborted) {
        setPdfPages(rendered.pages);
        setPdfTotalPages(rendered.totalPages);
        setPdfTruncated(rendered.truncated);
      }
      return rendered.pages;
    } catch (err) {
      console.error('PDF preview render failed:', err);
      if (!controller.signal.aborted) {
        setPdfError(true);
      }
      return [];
    } finally {
      if (!controller.signal.aborted) {
        setPdfLoading(false);
        setPdfProgress(null);
      }
    }
  };

  const handleOpenFile = async (order: PrintOrder) => {
    onTapSound();
    let url = '';
    let blob: Blob | null = null;
    let fileName = order.fileName;
    let contentType =
      order.fileType === 'pdf'
        ? 'application/pdf'
        : order.fileType === 'image'
          ? 'image/*'
          : 'application/octet-stream';
    let isObjectUrl = false;

    if (order.fileUrl) {
      url = order.fileUrl;
    } else if (isChunkedStoragePath(order.storagePath)) {
      setDownloadingId(order.id);
      try {
        const res = await downloadOrderFileFromFirestoreChunks(
          shop.slug,
          order.id,
          shop.ownerId,
          order.fileName,
          order.storagePath
        );
        blob = res.blob;
        url = URL.createObjectURL(res.blob);
        fileName = res.fileName;
        contentType = res.contentType;
        isObjectUrl = true;
      } catch {
        onNotify('تعذّر فتح الملف من الخادم، قد يكون محذوفاً أو الاتصال غير مستقر.', 'error');
        setDownloadingId(null);
        return;
      } finally {
        setDownloadingId(null);
      }
    } else if (order.localFileKey) {
      const localBlob = await getLocalFileBlob(order.localFileKey);
      if (localBlob) {
        blob = localBlob;
        url = URL.createObjectURL(localBlob);
        contentType = localBlob.type || contentType;
        isObjectUrl = true;
      }
    }

    if (!url) {
      onNotify('هذا الطلب لا يحتوي على ملف مرفق للفتح.', 'info');
      return;
    }

    const isPdf = order.fileType === 'pdf' || contentType === 'application/pdf';

    // Release any previously open object URL before replacing it
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    if (isObjectUrl) {
      activeObjectUrlRef.current = url;
    }

    // Reset previous PDF render state & open modal
    setPdfPages([]);
    setPdfTotalPages(0);
    setPdfTruncated(false);
    setPdfError(false);
    setPdfProgress(null);
    setPreviewFile({ order, url, blob, fileName, contentType, isObjectUrl });

    // Automatically advance status bar: وصل الطلب -> تم فتح الملف
    if (order.status === 'received') {
      try {
        await onAdvanceStatus(order, 'printing');
        setPreviewFile((prev) =>
          prev ? { ...prev, order: { ...prev.order, status: 'printing' } } : null
        );
        onNotify('تم فتح الملف وتحديث حالة الطلب.');
      } catch {
        // leave file open even if status update fails
      }
    }

    // Render PDF pages to crisp images so Android Chrome & iOS Safari preview and print the REAL file
    if (isPdf) {
      if (blob) {
        void loadPdfPreview(blob);
      } else {
        setPdfLoading(true);
        try {
          const resp = await fetch(url);
          const fetchedBlob = await resp.blob();
          setPreviewFile((prev) => (prev ? { ...prev, blob: fetchedBlob } : null));
          await loadPdfPreview(fetchedBlob);
        } catch {
          setPdfLoading(false);
          setPdfError(true);
        }
      }
    }
  };

  const handleShareOrDownloadOriginal = async () => {
    if (!previewFile) return;
    onTapSound();
    const { blob, fileName, contentType, url, isObjectUrl } = previewFile;

    if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([blob], fileName, {
          type: contentType || blob.type || 'application/octet-stream',
        });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: fileName,
            files: [file],
          });
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        // Share unsupported — fall through to download
      }
    }

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    if (!isObjectUrl) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const markPrinted = async (order: PrintOrder) => {
    if (order.status === 'received' || order.status === 'printing') {
      await onAdvanceStatus(order, 'ready');
      setPreviewFile((prev) =>
        prev ? { ...prev, order: { ...prev.order, status: 'ready' } } : null
      );
      onNotify('تم إرسال الملف للطابعة وتحديث الحالة إلى «تمت الطباعة».');
    }
  };

  const handleSendToPrinter = async () => {
    if (!previewFile) return;
    onTapSound();
    setSendingToPrint(true);
    const { order, url, blob, contentType } = previewFile;
    const isImage = order.fileType === 'image' || contentType.startsWith('image/');
    const isPdf = order.fileType === 'pdf' || contentType === 'application/pdf';

    try {
      if (isImage) {
        await waitForImagesAndPrint([url]);
        await markPrinted(order);
        return;
      }

      if (isPdf) {
        let pagesToPrint = pdfPages;
        if (pagesToPrint.length === 0 && blob) {
          pagesToPrint = await loadPdfPreview(blob);
        }
        if (pagesToPrint.length === 0) {
          onNotify('تعذّر تجهيز صفحات الملف للطباعة المباشرة، استخدم زر «مشاركة / فتح الأصلي».', 'info');
          await handleShareOrDownloadOriginal();
          return;
        }
        await waitForImagesAndPrint(pagesToPrint.map((p) => p.dataUrl));
        await markPrinted(order);
        return;
      }

      // Word / Excel / PowerPoint: never print the app UI; share/open with native app
      await handleShareOrDownloadOriginal();
      onNotify('افتح الملف في تطبيق Word أو Office للطباعة، ثم اضغط «تمت الطباعة».', 'info');
    } catch {
      cleanupPrintPortal();
      onNotify('تعذّر تشغيل الطباعة مباشرة، يمكنك استخدام زر «مشاركة / فتح الأصلي».', 'info');
    } finally {
      setSendingToPrint(false);
    }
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
    { key: 'received', label: 'وصل الطلب' },
    { key: 'printing', label: 'تم فتح الملف' },
    { key: 'ready', label: 'تمت الطباعة' },
    { key: 'picked_up', label: 'تم الاستلام' },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 no-print">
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
                      className="btn-glass-secondary rounded-xl px-3 py-1.5 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 min-h-[36px] cursor-pointer disabled:opacity-60 border-sky-300/35 text-sky-200"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-sky-300" />
                      {downloadingId === order.id ? 'جاري الفتح...' : 'فتح الملف'}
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
                        ? `مرحباً ${order.studentName}، تمت طباعة طلبك رقم #${order.orderNumber} في ${shop.name} وهو جاهز للاستلام الآن ✅\nالمبلغ: ${formatPrice(order.totalPrice, shop.currency)}`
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

      {/* Isolated Print Portal directly under document.body — ONLY actual file pages ever print */}
      {printPageUrls.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="print-file-portal" aria-hidden="true">
            {printPageUrls.map((src, idx) => (
              <img
                key={`${idx}-${src.slice(-16)}`}
                src={src}
                alt={`صفحة ${idx + 1}`}
                className="print-file-page"
              />
            ))}
          </div>,
          document.body
        )}

      {/* In-App File Preview & Print Modal (Portaled to document.body so it ALWAYS sits above mobile bottom navbar) */}
      {previewFile && typeof document !== 'undefined' && (() => {
        const isImage =
          previewFile.order.fileType === 'image' || previewFile.contentType.startsWith('image/');
        const isPdf =
          previewFile.order.fileType === 'pdf' || previewFile.contentType === 'application/pdf';
        const isOffice = !isImage && !isPdf;

        return createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 no-print"
            onClick={closePreview}
          >
            <div
              className="glass-surface-elevated w-full max-w-3xl h-[92dvh] max-h-[92dvh] rounded-[24px] sm:rounded-[28px] flex flex-col overflow-hidden animate-glass-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">
                    {previewFile.fileName}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    طلب <span className="ltr-isolate font-bold text-sky-300">#{previewFile.order.orderNumber}</span>
                    {' · '}{previewFile.order.studentName}
                    {' · '}{previewFile.order.pagesCount} صفحة · {previewFile.order.copies} نسخة
                    {' · '}{previewFile.order.colorMode === 'color' ? 'ملون' : 'أبيض وأسود'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="إغلاق"
                  className="h-9 w-9 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 bg-[#040A14] overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-2.5 sm:p-4 pb-6">
                {isImage ? (
                  <div className="min-h-full flex items-center justify-center">
                    <img
                      src={previewFile.url}
                      alt={previewFile.fileName}
                      className="max-w-full max-h-[72dvh] object-contain rounded-xl bg-white"
                    />
                  </div>
                ) : isPdf ? (
                  pdfLoading ? (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-3 p-6">
                      <Loader2 className="h-8 w-8 animate-spin text-sky-300" />
                      <p className="text-sm font-bold text-white">جاري تجهيز صفحات PDF للعرض والطباعة...</p>
                      {pdfProgress && (
                        <p className="text-xs text-sky-300 tabular-nums ltr-isolate">
                          {pdfProgress.done} / {pdfProgress.total}
                        </p>
                      )}
                    </div>
                  ) : pdfPages.length > 0 ? (
                    <div className="space-y-3 max-w-2xl mx-auto">
                      {pdfTruncated && (
                        <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200 text-center">
                          يعرض أول {pdfPages.length} صفحة من أصل {pdfTotalPages}. لطباعة الملف كاملاً اضغط «مشاركة / فتح الأصلي».
                        </div>
                      )}
                      {pdfPages.map((p) => (
                        <div key={p.pageNumber} className="space-y-1">
                          <img
                            src={p.dataUrl}
                            alt={`صفحة ${p.pageNumber}`}
                            className="w-full h-auto rounded-lg bg-white shadow-lg block"
                          />
                          <p className="text-center text-[10px] text-slate-400 tabular-nums ltr-isolate">
                            {p.pageNumber} / {pdfTotalPages}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4 max-w-sm mx-auto">
                      <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
                        <FileText className="h-7 w-7" />
                      </div>
                      <p className="text-sm font-bold text-white">
                        {pdfError ? 'تعذّر عرض صفحات ملف PDF داخل المتصفح' : 'الملف جاهز للفتح'}
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        اضغط الزر بالأسفل لفتح الملف الأصلي أو مشاركته مع تطبيق الطباعة في هاتفك.
                      </p>
                      <button
                        type="button"
                        onClick={handleShareOrDownloadOriginal}
                        className="btn-glass-secondary inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer"
                      >
                        <Share2 className="h-4 w-4 text-sky-300" />
                        مشاركة / فتح الملف الأصلي
                      </button>
                    </div>
                  )
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4 max-w-sm mx-auto">
                    <div className="mx-auto h-16 w-16 rounded-2xl bg-sky-400/12 border border-sky-300/25 flex items-center justify-center">
                      <FileIcon type={previewFile.order.fileType} />
                    </div>
                    <p className="text-sm font-bold text-white break-all">{previewFile.fileName}</p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      هذا النوع من الملفات يُفتح ويُطبع عبر تطبيقات الجهاز (Word / Excel / PowerPoint).
                    </p>
                    <button
                      type="button"
                      onClick={handleShareOrDownloadOriginal}
                      className="btn-glass-secondary inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer"
                    >
                      <ExternalLink className="h-4 w-4 text-sky-300" />
                      فتح / مشاركة الملف للطباعة
                    </button>
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-white/10 flex flex-wrap items-center gap-2.5 shrink-0 pb-safe">
                {isOffice ? (
                  <>
                    <button
                      type="button"
                      onClick={handleShareOrDownloadOriginal}
                      className="btn-glass-primary flex-1 rounded-2xl py-3 px-4 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>فتح للطباعة</span>
                    </button>
                    {(previewFile.order.status === 'received' || previewFile.order.status === 'printing') && (
                      <button
                        type="button"
                        onClick={async () => {
                          onTapSound();
                          await markPrinted(previewFile.order);
                        }}
                        className="btn-glass-secondary rounded-2xl py-3 px-3.5 text-xs font-bold min-h-[48px] text-emerald-300 border-emerald-400/35 cursor-pointer"
                      >
                        تمت الطباعة
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={sendingToPrint || (isPdf && pdfLoading)}
                    onClick={handleSendToPrinter}
                    className="btn-glass-primary flex-1 rounded-2xl py-3 px-4 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
                  >
                    {sendingToPrint ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Printer className="h-4 w-4" />
                    )}
                    <span>
                      {sendingToPrint
                        ? 'جاري تجهيز الطباعة...'
                        : isPdf && pdfLoading
                          ? 'جاري تحميل الصفحات...'
                          : 'إرسال للطابعة'}
                    </span>
                  </button>
                )}

                {!isOffice && (
                  <button
                    type="button"
                    onClick={handleShareOrDownloadOriginal}
                    className="btn-glass-secondary rounded-2xl py-3 px-3.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 min-h-[48px] cursor-pointer"
                    title="فتح أو مشاركة الملف الأصلي"
                  >
                    <Share2 className="h-4 w-4 text-sky-300" />
                    <span className="hidden sm:inline">مشاركة / أصلي</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={closePreview}
                  className="btn-glass-secondary rounded-2xl py-3 px-4 text-xs font-semibold min-h-[48px] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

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
