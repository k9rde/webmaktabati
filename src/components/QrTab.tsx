import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  FileDown,
  Image as ImageIcon,
  Printer,
  Share2,
} from 'lucide-react';
import { Shop } from '../types';
import {
  buildShopUrl,
  downloadQrPosterPdf,
  downloadQrPosterPng,
  shareQrPoster,
} from '../lib/posterExport';

interface Props {
  shop: Shop;
  onOpenCustomerPreview: () => void;
  onTapSound: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const QrTab: React.FC<Props> = ({
  shop,
  onOpenCustomerPreview,
  onTapSound,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | 'share' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [printingPoster, setPrintingPoster] = useState(false);

  const shopUrl = buildShopUrl(shop.slug);

  useEffect(() => {
    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, shopUrl, {
        width: 280,
        margin: 1,
        color: { dark: '#050B16', light: '#FFFFFF' },
        errorCorrectionLevel: 'H',
      }).catch((err) => console.error('QR render failed:', err));
    }

    QRCode.toDataURL(shopUrl, {
      width: 640,
      margin: 2,
      color: { dark: '#050B16', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR data URL failed:', err));
  }, [shopUrl]);

  useEffect(() => {
    const handleAfterPrint = () => setPrintingPoster(false);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handleCopy = async () => {
    onTapSound();
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopied(true);
      onNotify('تم نسخ رابط المكتبة بنجاح.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('تعذّر النسخ التلقائي، يمكنك نسخ الرابط يدوياً.', 'info');
    }
  };

  const handlePrintPoster = () => {
    onTapSound();
    setPrintingPoster(true);
    setTimeout(() => {
      try {
        window.print();
      } catch {
        setPrintingPoster(false);
        onNotify('تعذّر فتح نافذة الطباعة على هذا الجهاز.', 'error');
      }
    }, 80);
  };

  const handleExportPng = async () => {
    onTapSound();
    setExporting('png');
    try {
      await downloadQrPosterPng(shop);
      onNotify('تم تنزيل ملصق الباركود بصيغة PNG.');
    } catch {
      onNotify('تعذّر تصدير الصورة.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    onTapSound();
    setExporting('pdf');
    try {
      await downloadQrPosterPdf(shop);
      onNotify('تم تصدير ملصق A4 بصيغة PDF جاهز للطباعة.');
    } catch {
      onNotify('تعذّر تصدير ملف PDF.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleShare = async () => {
    onTapSound();
    setExporting('share');
    try {
      const res = await shareQrPoster(shop);
      onNotify(res === 'shared' ? 'تمت مشاركة الملصق بنجاح.' : 'تم حفظ الملصق على جهازك.');
    } catch {
      // user cancelled share sheet
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div className="no-print text-center">
        <h2 className="text-xl sm:text-2xl font-bold text-white mb-1">باركود المكتبة للزبائن</h2>
        <p className="text-xs sm:text-sm text-slate-300">
          اطبع الملصق وعلّقه في المكتبة ليتمكن الطلاب من إرسال ملفاتهم فوراً من هواتفهم
        </p>
      </div>

      <div className="no-print glass-surface-elevated rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center animate-glass-in">
        <div className="mb-4 flex flex-col items-center">
          {shop.logoUrl && (
            <img
              src={shop.logoUrl}
              alt={shop.name}
              className="w-16 h-16 rounded-2xl object-cover border border-white/15 shadow-lg mb-3"
            />
          )}
          <h3 className="text-xl font-extrabold text-white">{shop.name}</h3>
          {shop.location && <p className="text-xs text-slate-400 mt-1">{shop.location}</p>}
        </div>

        <div className="rounded-[28px] bg-white p-3.5 sm:p-4 shadow-[0_0_40px_rgba(56,189,248,0.28)] mb-5 w-full max-w-[292px] mx-auto">
          <canvas ref={canvasRef} className="block w-full aspect-square !h-auto" />
        </div>

        <div className="w-full glass-surface-soft rounded-2xl p-2.5 sm:p-3 flex items-center justify-between gap-2 mb-2.5 min-w-0">
          <span className="text-[11px] sm:text-xs text-sky-200 ltr-isolate truncate px-1.5 min-w-0">{shopUrl}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="btn-glass-secondary rounded-xl px-3 sm:px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 min-h-[38px] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-teal-300" /> : <Copy className="h-3.5 w-3.5 text-sky-300" />}
            {copied ? 'تم النسخ' : 'نسخ'}
          </button>
        </div>

        {typeof window !== 'undefined' && !window.location.hostname.endsWith('github.io') && (
          <p className="text-[11px] text-slate-400 mb-5">
            الرابط المختصر بعد تفعيل GitHub Pages:
            {' '}
            <span className="ltr-isolate text-sky-300/90 font-medium">k9rde.github.io/webmaktabati/?shop={shop.slug}</span>
          </p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full mb-3">
          <button
            type="button"
            onClick={handlePrintPoster}
            className="btn-glass-secondary rounded-2xl py-3 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[48px] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-sky-300" />
            <span>طباعة مباشرة</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={handleExportPng}
            className="btn-glass-secondary rounded-2xl py-3 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[48px] cursor-pointer"
          >
            <ImageIcon className="h-4 w-4 text-sky-300" />
            <span>{exporting === 'png' ? 'جاري...' : 'تصدير PNG'}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={handleExportPdf}
            className="btn-glass-secondary rounded-2xl py-3 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[48px] cursor-pointer"
          >
            <FileDown className="h-4 w-4 text-teal-300" />
            <span>{exporting === 'pdf' ? 'جاري...' : 'PDF A4'}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={handleShare}
            className="btn-glass-primary rounded-2xl py-3 px-3 text-xs inline-flex items-center justify-center gap-1.5 min-h-[48px] cursor-pointer"
          >
            <Share2 className="h-4 w-4" />
            <span>مشاركة الملصق</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onTapSound();
            onOpenCustomerPreview();
          }}
          className="text-xs font-semibold text-sky-300 hover:text-sky-200 inline-flex items-center gap-1.5 mt-2 py-2 cursor-pointer"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          معاينة صفحة الزبون الآن
        </button>
      </div>

      {printingPoster && (
        <div className="print-only print-ticket rounded-3xl text-center space-y-6 mx-auto" dir="rtl">
          <div className="space-y-2">
            {shop.logoUrl && (
              <img
                src={shop.logoUrl}
                alt={shop.name}
                className="w-24 h-24 rounded-3xl object-cover mx-auto border border-slate-300"
              />
            )}
            <h1 className="text-3xl font-extrabold text-slate-900">{shop.name}</h1>
            {shop.location && <p className="text-base text-slate-600">{shop.location}</p>}
            {shop.workingHours && <p className="text-sm text-slate-500">أوقات الدوام: {shop.workingHours}</p>}
          </div>

          <div className="py-4">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR ${shop.name}`}
                className="w-full max-w-[320px] aspect-square h-auto mx-auto border-2 border-slate-900 rounded-3xl p-2 bg-white"
              />
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xl font-bold text-slate-900">امسح الباركود بكاميرا هاتفك لإرسال ملفات الطباعة</p>
            <p className="text-sm text-slate-600">بدون تسجيل دخول • اختر نوع الطباعة والتغليف وتابع حالة طلبك مباشرة</p>
            <p className="text-xs text-slate-500 ltr-isolate pt-2">{shopUrl}</p>
            {shop.phone && (
              <p className="text-sm font-semibold text-slate-700 pt-1">
                للاستفسار: <span className="ltr-isolate">{shop.phone}</span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
