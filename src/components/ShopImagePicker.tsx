import React, { useRef, useState } from 'react';
import { Camera, Loader2, Trash2, Upload } from 'lucide-react';
import maktabatiIcon from '../assets/images/maktabati_icon_1797695839362.jpg';

interface Props {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
}

const DEFAULT_LOGO = maktabatiIcon;

async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('INVALID_IMAGE'));
      el.src = objectUrl;
    });

    const size = 220;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_ERROR');

    // Center-crop square cover draw
    const minSide = Math.min(img.width, img.height);
    const sx = (img.width - minSide) / 2;
    const sy = (img.height - minSide) / 2;

    ctx.fillStyle = '#091B2C';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    // Prefer WebP for crisp small payload; fallback to JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.8);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 55000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    if (dataUrl.length > 58000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const ShopImagePicker: React.FC<Props> = ({
  value,
  onChange,
  label = 'صورة المكتبة أو الشعار (اختياري)',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePick = async (file: File | null) => {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP / HEIC).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('حجم الصورة كبير جداً، يرجى اختيار صورة أقل من 15MB.');
      return;
    }

    setProcessing(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      onChange(compressed);
    } catch {
      setError('تعذّر قراءة الصورة، جرّب صورة أخرى.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-200">{label}</label>

      <div className="glass-surface-soft rounded-2xl p-3 flex items-center gap-3.5">
        <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-[18px] overflow-hidden border border-white/25 bg-[#091B2C] shrink-0">
          <img
            src={value || DEFAULT_LOGO}
            alt="صورة المكتبة"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          {processing && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="btn-glass-secondary rounded-xl px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer"
            >
              {value ? <Camera className="h-4 w-4 text-sky-300" /> : <Upload className="h-4 w-4 text-sky-300" />}
              <span>{value ? 'تغيير الصورة' : 'رفع صورة للمكتبة أو الشعار'}</span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="rounded-xl px-2.5 py-2 text-xs font-semibold border border-rose-400/30 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20 inline-flex items-center gap-1 min-h-[40px] cursor-pointer"
                aria-label="حذف الصورة"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>إزالة</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-400">
            تُضغط الصورة تلقائياً بجودة عالية لتظهر بسرعة في صفحة الزبائن
          </p>
        </div>
      </div>

      {error && <p className="text-xs text-rose-300">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handlePick(e.target.files?.[0] || null);
          e.target.value = '';
        }}
      />
    </div>
  );
};
