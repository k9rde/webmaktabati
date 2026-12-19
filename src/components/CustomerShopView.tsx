import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import {
  ColorMode,
  FILE_TYPE_META,
  FileCategory,
  MAX_UPLOAD_BYTES,
  ORDER_STATUS_META,
  OrderTracking,
  Shop,
} from '../types';
import {
  calculateOrderPrice,
  detectFileCategory,
  formatBytes,
  formatPrice,
  generateSafeId,
  parsePageRangeCount,
} from '../lib/pricing';
import { countPdfPages } from '../lib/pdfUtils';
import {
  subscribeOrderTracking,
  subscribePublicShop,
  submitOrderTransaction,
  uploadOrderFileToFirestoreChunks,
} from '../lib/shopService';
import {
  addGuestOrder,
  clearCustomerLastOrder,
  loadCustomerLastOrder,
  loadGuestOrders,
  loadGuestShop,
  saveCustomerLastOrder,
  saveLocalFileBlob,
} from '../lib/localStore';
import { OrderProgressSteps, PriceChip } from './GlassUI';
import { CelebrationParticles } from './CelebrationParticles';
import { playClickSound, playSuccessChime } from '../lib/audio';
import maktabatiIcon from '../assets/images/maktabati_icon_1797695839362.jpg';

interface Props {
  slug: string;
  soundEnabled: boolean;
  onBackToOwner?: () => void;
}

export const CustomerShopView: React.FC<Props> = ({ slug, soundEnabled, onBackToOwner }) => {
  const [shop, setShop] = useState<Shop | null>(null);
  const [isLocalPreview, setIsLocalPreview] = useState(false);
  const [loadingShop, setLoadingShop] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Form state
  const [file, setFile] = useState<File | null>(null);
  const [fileType, setFileType] = useState<FileCategory>('pdf');
  const [countingPdf, setCountingPdf] = useState(false);
  const [pagesCount, setPagesCount] = useState(1);
  const [pageRange, setPageRange] = useState('');
  const [copies, setCopies] = useState(1);
  const [colorMode, setColorMode] = useState<ColorMode>('bw');
  const [duplex, setDuplex] = useState(false);
  const [binding, setBinding] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Confirmation & live tracker
  const [activeTrackingId, setActiveTrackingId] = useState<string | null>(null);
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState<number | null>(null);
  const [liveTracking, setLiveTracking] = useState<OrderTracking | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const prevStatusRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load shop (Firestore first, fallback to matching guest local shop)
  useEffect(() => {
    setLoadingShop(true);
    setNotFound(false);

    const guestShop = loadGuestShop();
    if (guestShop && guestShop.slug === slug) {
      setShop(guestShop);
      setIsLocalPreview(true);
      setLoadingShop(false);
      // Also check if Firestore has it in case user migrated
      const unsub = subscribePublicShop(
        slug,
        (remote) => {
          if (remote) {
            setShop(remote);
            setIsLocalPreview(false);
          }
        },
        () => {}
      );
      return unsub;
    }

    const unsub = subscribePublicShop(
      slug,
      (remote) => {
        setLoadingShop(false);
        if (remote) {
          setShop(remote);
          setIsLocalPreview(false);
          setNotFound(false);
        } else {
          setNotFound(true);
        }
      },
      () => {
        setLoadingShop(false);
        setNotFound(true);
      }
    );
    return unsub;
  }, [slug]);

  // Restore last submitted order tracking from localStorage
  useEffect(() => {
    const saved = loadCustomerLastOrder(slug);
    if (saved) {
      setActiveTrackingId(saved.trackingId);
      setConfirmedOrderNumber(saved.orderNumber);
    }
  }, [slug]);

  // Live 4-step tracker listener
  useEffect(() => {
    if (!activeTrackingId) return;
    if (isLocalPreview) {
      const checkLocal = () => {
        const orders = loadGuestOrders();
        const found = orders.find((o) => o.trackingId === activeTrackingId);
        if (found) {
          setLiveTracking({
            trackingId: found.trackingId,
            orderId: found.id,
            shopSlug: found.shopSlug,
            ownerId: found.ownerId,
            orderNumber: found.orderNumber,
            status: found.status,
            totalPrice: found.totalPrice,
            pagesCount: found.pagesCount,
            copies: found.copies,
            colorMode: found.colorMode,
            duplex: found.duplex,
            binding: found.binding,
            createdAt: found.createdAt,
            updatedAt: found.updatedAt,
          });
        }
      };
      checkLocal();
      const id = window.setInterval(checkLocal, 3000);
      return () => window.clearInterval(id);
    }

    const unsub = subscribeOrderTracking(slug, activeTrackingId, (trk) => {
      if (trk) {
        if (prevStatusRef.current && prevStatusRef.current !== 'ready' && trk.status === 'ready') {
          playSuccessChime(soundEnabled);
          setBurstKey(Date.now());
        }
        prevStatusRef.current = trk.status;
        setLiveTracking(trk);
      }
    });
    return unsub;
  }, [slug, activeTrackingId, isLocalPreview, soundEnabled]);

  const effectivePages = useMemo(() => {
    const parsed = parsePageRangeCount(pageRange, Math.max(pagesCount, 5000));
    return parsed ?? Math.max(1, pagesCount);
  }, [pageRange, pagesCount]);

  const priceBreakdown = useMemo(() => {
    if (!shop) return null;
    return calculateOrderPrice({
      pricing: shop.pricing,
      pagesCount: effectivePages,
      copies,
      colorMode,
      duplex,
      binding,
    });
  }, [shop, effectivePages, copies, colorMode, duplex, binding]);

  const handleFilePick = async (picked: File | null) => {
    setError(null);
    if (!picked) return;
    if (picked.size > MAX_UPLOAD_BYTES) {
      setError('حجم الملف يتجاوز الحد الأقصى المسموح به (10MB).');
      return;
    }
    playClickSound(soundEnabled);
    setFile(picked);
    const cat = detectFileCategory(picked.name, picked.type);
    setFileType(cat);
    if (cat === 'pdf') {
      setCountingPdf(true);
      const count = await countPdfPages(picked);
      setCountingPdf(false);
      if (count) setPagesCount(count);
    } else if (cat === 'image') {
      setPagesCount(1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop || !priceBreakdown) return;
    setError(null);

    if (!shop.isOpen) {
      setError('عذراً، المكتبة مغلقة حالياً ولا تستقبل طلبات جديدة.');
      return;
    }
    if (!file) {
      setError('يرجى رفع الملف المطلوب طباعته أولاً.');
      return;
    }
    if (!studentName.trim()) {
      setError('يرجى كتابة اسمك للتعريف عند الاستلام.');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    try {
      const orderId = generateSafeId('ord');
      const trackingId = generateSafeId('trk');

      if (isLocalPreview) {
        const localKey = `file_${orderId}`;
        await saveLocalFileBlob(localKey, file);
        setUploadProgress(100);
        const { order } = addGuestOrder({
          id: orderId,
          shopSlug: shop.slug,
          ownerId: shop.ownerId,
          trackingId,
          source: 'customer',
          studentName: studentName.trim(),
          studentPhone: studentPhone.trim(),
          fileName: file.name,
          fileType,
          fileSize: file.size,
          fileUrl: '',
          storagePath: '',
          localFileKey: localKey,
          pagesCount: effectivePages,
          pageRange: pageRange.trim() || 'الكل',
          copies,
          colorMode,
          duplex,
          binding,
          notes: notes.trim(),
          totalPrice: priceBreakdown.totalPrice,
        });
        saveCustomerLastOrder(slug, order.trackingId, order.orderNumber);
        setConfirmedOrderNumber(order.orderNumber);
        setActiveTrackingId(order.trackingId);
        setLiveTracking({
          trackingId: order.trackingId,
          orderId: order.id,
          shopSlug: order.shopSlug,
          ownerId: order.ownerId,
          orderNumber: order.orderNumber,
          status: order.status,
          totalPrice: order.totalPrice,
          pagesCount: order.pagesCount,
          copies: order.copies,
          colorMode: order.colorMode,
          duplex: order.duplex,
          binding: order.binding,
          createdAt: order.createdAt,
          updatedAt: order.updatedAt,
        });
      } else {
        const uploaded = await uploadOrderFileToFirestoreChunks(
          slug,
          orderId,
          shop.ownerId,
          file,
          setUploadProgress
        );

        const result = await submitOrderTransaction({
          shopSlug: slug,
          orderId,
          source: 'customer',
          studentName: studentName.trim(),
          studentPhone: studentPhone.trim(),
          fileName: file.name,
          fileType,
          fileSize: file.size,
          fileUrl: uploaded.fileUrl,
          storagePath: uploaded.storagePath,
          pagesCount: effectivePages,
          pageRange: pageRange.trim() || 'الكل',
          copies,
          colorMode,
          duplex,
          binding,
          notes: notes.trim(),
          totalPrice: priceBreakdown.totalPrice,
        });

        saveCustomerLastOrder(slug, result.trackingId, result.orderNumber);
        setConfirmedOrderNumber(result.orderNumber);
        setActiveTrackingId(result.trackingId);
      }

      playSuccessChime(soundEnabled);
      setBurstKey(Date.now());
    } catch (err) {
      if (err instanceof Error && err.message === 'SHOP_CLOSED') {
        setError('أُغلقت المكتبة مؤقتاً ولا يمكن استقبال الطلب الآن.');
      } else if (err instanceof Error && err.message === 'FILE_TOO_LARGE') {
        setError('حجم الملف يتجاوز الحد الأقصى المسموح به (10MB).');
      } else {
        setError('حدث خطأ أثناء رفع الملف وإرسال الطلب، يرجى التحقق من الاتصال والمحاولة مجدداً.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleNewOrder = () => {
    playClickSound(soundEnabled);
    clearCustomerLastOrder(slug);
    setActiveTrackingId(null);
    setConfirmedOrderNumber(null);
    setLiveTracking(null);
    setFile(null);
    setPagesCount(1);
    setPageRange('');
    setCopies(1);
    setNotes('');
    setUploadProgress(0);
    setError(null);
  };

  if (loadingShop) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 relative z-10">
        <div className="glass-surface rounded-[28px] p-8 w-full max-w-md text-center">
          <Loader2 className="h-8 w-8 animate-spin text-sky-300 mx-auto mb-3" />
          <p className="text-sm text-slate-300">جاري تحميل صفحة المكتبة...</p>
        </div>
      </div>
    );
  }

  if (notFound || !shop) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 relative z-10">
        <div className="glass-surface-elevated rounded-[28px] p-8 w-full max-w-md text-center">
          <h1 className="text-xl font-bold text-white mb-2">المكتبة غير موجودة</h1>
          <p className="text-sm text-slate-300 mb-6">
            تأكد من مسح رمز الباركود الصحيح أو مراجعة الرابط (<span className="ltr-isolate">{slug}</span>).
          </p>
          {onBackToOwner && (
            <button
              type="button"
              onClick={onBackToOwner}
              className="btn-glass-primary rounded-2xl px-6 py-3 text-sm cursor-pointer"
            >
              العودة لبوابة المكتبة
            </button>
          )}
        </div>
      </div>
    );
  }

  const displayOrderNum = liveTracking?.orderNumber ?? confirmedOrderNumber;

  return (
    <div className="min-h-[100dvh] px-4 pt-safe pb-safe py-5 relative z-10">
      <CelebrationParticles burstKey={burstKey} />

      <div className="max-w-xl mx-auto space-y-4">
        {onBackToOwner && (
          <button
            type="button"
            onClick={onBackToOwner}
            className="btn-glass-secondary rounded-xl px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="h-4 w-4" />
            العودة للوحة صاحب المكتبة
          </button>
        )}

        {/* Shop Hero Card */}
        <header className="glass-surface rounded-[24px] sm:rounded-[28px] p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
          <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-[16px] sm:rounded-[18px] overflow-hidden border border-white/25 bg-[#091B2C] shrink-0">
            <img
              src={shop.logoUrl || maktabatiIcon}
              alt={shop.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-extrabold text-white truncate">{shop.name}</h1>
              <span
                className={`text-[11px] font-bold ${
                  shop.isOpen ? 'text-teal-300' : 'text-rose-300'
                }`}
              >
                {shop.isOpen ? '· مفتوح للطلبات' : '· مغلق حالياً'}
              </span>
            </div>
            <div className="mt-1 space-y-0.5 text-xs text-slate-300">
              {shop.location && (
                <p className="flex items-center gap-1.5 truncate">
                  <MapPin className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  {shop.location}
                </p>
              )}
              <div className="flex items-center gap-3 flex-wrap text-slate-400">
                {shop.workingHours && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {shop.workingHours}
                  </span>
                )}
                {shop.phone && (
                  <span className="inline-flex items-center gap-1 ltr-isolate">
                    <Phone className="h-3 w-3" />
                    {shop.phone}
                  </span>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Compact Live Shop Pricing Strip */}
        {!activeTrackingId && (
          <div className="glass-surface-soft rounded-[22px] p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px]">
            <div>
              <p className="text-slate-400">عادي وجه</p>
              <p className="font-bold text-white tabular-nums ltr-isolate mt-0.5">
                {formatPrice(shop.pricing.bwSingle, shop.currency)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">عادي وجهين</p>
              <p className="font-bold text-white tabular-nums ltr-isolate mt-0.5">
                {formatPrice(shop.pricing.bwDouble, shop.currency)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">ملون وجه</p>
              <p className="font-bold text-sky-200 tabular-nums ltr-isolate mt-0.5">
                {formatPrice(shop.pricing.colorSingle, shop.currency)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">ملون وجهين</p>
              <p className="font-bold text-sky-200 tabular-nums ltr-isolate mt-0.5">
                {formatPrice(shop.pricing.colorDouble, shop.currency)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 border-white/10 pt-2 sm:pt-0">
              <p className="text-slate-400">غلاف تجليد</p>
              <p className="font-bold text-amber-200 tabular-nums ltr-isolate mt-0.5">
                {formatPrice(shop.pricing.bindingFee, shop.currency)}
              </p>
            </div>
          </div>
        )}

        {/* Active Confirmation + Live 4-Step Tracker */}
        {activeTrackingId && displayOrderNum ? (
          <div className="glass-surface-elevated rounded-[28px] p-6 sm:p-7 text-center space-y-6 animate-glass-in">
            <div className="mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-sky-400 to-teal-400 text-[#04101D] flex items-center justify-center shadow-[0_0_32px_rgba(56,189,248,0.5)]">
              <CheckCircle2 className="h-9 w-9" />
            </div>

            <div>
              <p className="text-xs font-semibold text-teal-300 mb-1">تم إرسال طلبك بنجاح</p>
              <div className="text-5xl font-extrabold text-white tabular-nums ltr-isolate my-2">
                #{displayOrderNum}
              </div>
              <p className="text-sm font-semibold text-sky-100 leading-relaxed max-w-sm mx-auto">
                احتفظ بهذا الرقم وقدّمه لصاحب المكتبة عند الاستلام
              </p>
            </div>

            <div className="glass-surface-soft rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>الحالة الآن:</span>
                <strong className="text-sky-300">
                  {ORDER_STATUS_META[liveTracking?.status || 'received'].label}
                </strong>
              </div>
              <OrderProgressSteps status={liveTracking?.status || 'received'} />
              {liveTracking && (
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    {liveTracking.pagesCount} صفحة · {liveTracking.copies} نسخة ·{' '}
                    {liveTracking.colorMode === 'color' ? 'ملون' : 'أبيض وأسود'}
                  </span>
                  <PriceChip amount={liveTracking.totalPrice} currency={shop.currency} size="sm" />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleNewOrder}
              className="btn-glass-primary w-full rounded-2xl py-3.5 text-sm inline-flex items-center justify-center gap-2 min-h-[50px] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              إرسال ملف آخر
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pb-6">
            {/* File Upload Zone */}
            <div className="glass-surface rounded-[26px] p-5">
              <label className="block text-sm font-bold text-white mb-3">
                1. ارفع الملف المطلوب طباعته
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0] || null;
                  if (dropped) handleFilePick(dropped);
                }}
                className={`w-full rounded-2xl border border-dashed transition-all p-6 flex flex-col items-center justify-center text-center gap-2 cursor-pointer ${
                  isDragging
                    ? 'border-teal-300 bg-teal-400/18 scale-[1.01]'
                    : 'border-sky-300/45 bg-sky-400/[0.06] hover:bg-sky-400/[0.11]'
                }`}
              >
                {file ? (
                  <>
                    <FileText className={`h-10 w-10 ${FILE_TYPE_META[fileType].colorClass}`} />
                    <p className="text-sm font-bold text-white break-all">{file.name}</p>
                    <p className="text-xs text-slate-300">
                      {FILE_TYPE_META[fileType].label} ·{' '}
                      <span className="ltr-isolate">{formatBytes(file.size)}</span>
                      {countingPdf && ' · جاري حساب صفحات PDF...'}
                    </p>
                    <span className="text-xs text-sky-300 inline-flex items-center gap-1 mt-1">
                      <RotateCcw className="h-3.5 w-3.5" /> تغيير الملف
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-11 w-11 text-sky-300" />
                    <p className="text-sm font-bold text-white">اضغط لاختيار ملف من جهازك</p>
                    <p className="text-xs text-slate-400">
                      PDF، Word، Excel، PowerPoint، الصور أو أي ملف حتى <span className="ltr-isolate">10MB</span>
                    </p>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
              />
            </div>

            {/* Print Options */}
            <div className="glass-surface rounded-[26px] p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">2. خيارات الطباعة</h2>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setColorMode('bw');
                  }}
                  className={`rounded-2xl py-3 px-3 text-xs font-bold border min-h-[48px] cursor-pointer transition-all ${
                    colorMode === 'bw'
                      ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D] border-white/40'
                      : 'glass-surface-soft text-slate-200'
                  }`}
                >
                  عادي (أبيض وأسود)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setColorMode('color');
                  }}
                  className={`rounded-2xl py-3 px-3 text-xs font-bold border min-h-[48px] cursor-pointer transition-all ${
                    colorMode === 'color'
                      ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D] border-white/40'
                      : 'glass-surface-soft text-slate-200'
                  }`}
                >
                  ملون
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setDuplex(false);
                  }}
                  className={`rounded-2xl py-3 px-3 text-xs font-bold border min-h-[48px] cursor-pointer transition-all ${
                    !duplex
                      ? 'bg-sky-400/20 text-sky-100 border-sky-300/55'
                      : 'glass-surface-soft text-slate-300'
                  }`}
                >
                  وجه واحد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setDuplex(true);
                  }}
                  className={`rounded-2xl py-3 px-3 text-xs font-bold border min-h-[48px] cursor-pointer transition-all ${
                    duplex
                      ? 'bg-sky-400/20 text-sky-100 border-sky-300/55'
                      : 'glass-surface-soft text-slate-300'
                  }`}
                >
                  وجهين
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setBinding(false);
                  }}
                  className={`rounded-2xl py-3 px-3 text-xs font-bold border min-h-[46px] cursor-pointer ${
                    !binding
                      ? 'bg-sky-400/20 text-sky-100 border-sky-300/55'
                      : 'glass-surface-soft text-slate-300'
                  }`}
                >
                  بدون تجليد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound(soundEnabled);
                    setBinding(true);
                  }}
                  className={`rounded-2xl py-3 px-3 text-xs font-bold border min-h-[46px] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    binding
                      ? 'bg-amber-400/20 text-amber-200 border-amber-300/55'
                      : 'glass-surface-soft text-slate-300'
                  }`}
                >
                  <BookOpen className="h-4 w-4" />
                  <span>غلاف تجليد</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">عدد الصفحات</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={pagesCount}
                    onChange={(e) => setPagesCount(Math.max(1, Number(e.target.value) || 1))}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm font-bold tabular-nums min-h-[46px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">عدد النسخ</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={copies}
                    onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm font-bold tabular-nums min-h-[46px]"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] text-slate-300 mb-1">نطاق الصفحات</label>
                  <input
                    type="text"
                    value={pageRange}
                    onChange={(e) => setPageRange(e.target.value)}
                    placeholder="مثال: 1-10"
                    maxLength={60}
                    className="input-glass w-full rounded-2xl px-3 py-2.5 text-sm min-h-[46px]"
                  />
                </div>
              </div>
            </div>

            {/* Student Details */}
            <div className="glass-surface rounded-[26px] p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-white">3. بيانات الاستلام</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    اسم الطالب <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="الاسم الكامل أو الثنائي"
                    maxLength={80}
                    className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">رقم الهاتف (اختياري)</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                    placeholder="0770 000 0000"
                    maxLength={30}
                    className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px] text-right"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظة لصاحب المكتبة (مثال: تكبيس من اليمين أو تغليف شفاف)"
                maxLength={500}
                className="input-glass w-full rounded-2xl px-4 py-3 text-sm resize-none"
              />
            </div>

            {/* Live Price Summary & Submit */}
            {priceBreakdown && (
              <div className="glass-surface-elevated rounded-[26px] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">التكلفة النهائية التقديرية</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">{priceBreakdown.description}</p>
                    {binding && (
                      <p className="text-[11px] text-amber-300 mt-0.5">
                        تشمل غلاف تجليد ({formatPrice(priceBreakdown.bindingCost, shop.currency)})
                      </p>
                    )}
                  </div>
                  <PriceChip amount={priceBreakdown.totalPrice} currency={shop.currency} size="lg" />
                </div>

                {submitting && uploadProgress > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-sky-200">
                      <span>جاري رفع الملف...</span>
                      <span className="tabular-nums ltr-isolate">{uploadProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-sky-400 to-teal-400 transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div className="rounded-2xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200 leading-relaxed">
                    <p>{error}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !shop.isOpen}
                  className="btn-glass-primary w-full rounded-2xl py-4 text-sm sm:text-base flex items-center justify-center gap-2 min-h-[54px] cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      جاري إرسال الطلب...
                    </>
                  ) : !shop.isOpen ? (
                    'المكتبة مغلقة حالياً'
                  ) : (
                    'إرسال الطلب وحجز الرقم التسلسلي'
                  )}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
