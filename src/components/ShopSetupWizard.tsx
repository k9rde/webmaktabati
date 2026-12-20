import React, { useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Phone, Store, Link2 } from 'lucide-react';
import { DEFAULT_PRICING, DEFAULT_PRINTERS, Shop } from '../types';
import { sanitizeSlug } from '../lib/pricing';
import { checkSlugAvailability } from '../lib/shopService';
import { ShopImagePicker } from './ShopImagePicker';

interface Props {
  ownerId: string;
  isGuest: boolean;
  onComplete: (shop: Omit<Shop, 'createdAt' | 'updatedAt' | 'nextOrderSeq'>) => Promise<void>;
  onCancel?: () => void;
}

const CURRENCIES = ['د.ع', 'ر.س', 'د.إ', 'د.أ', 'ج.م', '$'];

export const ShopSetupWizard: React.FC<Props> = ({ ownerId, isGuest, onComplete, onCancel }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [slug, setSlug] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [currency, setCurrency] = useState('د.ع');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');

  const handleSlugBlur = async () => {
    const clean = sanitizeSlug(slug);
    if (!clean || clean.length < 2) {
      setSlugStatus('idle');
      return;
    }
    setSlug(clean);
    if (isGuest) {
      setSlugStatus('ok');
      return;
    }
    setSlugStatus('checking');
    const available = await checkSlugAvailability(clean);
    setSlugStatus(available ? 'ok' : 'taken');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanSlug = sanitizeSlug(slug || name);

    if (!cleanName) {
      setError('يرجى كتابة اسم المكتبة.');
      return;
    }
    if (!cleanSlug || cleanSlug.length < 2) {
      setError('يرجى كتابة اسم مختصر للرابط بحروف إنجليزية وأرقام فقط (مثال: alnoor-print).');
      return;
    }

    setSubmitting(true);
    try {
      await onComplete({
        slug: cleanSlug,
        ownerId,
        name: cleanName,
        phone: phone.trim(),
        location: location.trim(),
        logoUrl: logoUrl.trim(),
        workingHours: 'يومياً 8:00 ص – 6:00 م',
        isOpen: true,
        currency,
        pricing: DEFAULT_PRICING,
        printers: DEFAULT_PRINTERS,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'SLUG_TAKEN') {
        setError('هذا الرابط مستخدم لمكتبة أخرى، يرجى اختيار اسم مختصر مختلف.');
        setSlugStatus('taken');
      } else {
        setError('تعذّر إنشاء المكتبة، تحقق من الاتصال وأعد المحاولة.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const previewSlug = sanitizeSlug(slug) || 'your-shop';

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 sm:p-6 pt-safe pb-safe relative z-10">
      <div className="glass-surface-elevated w-full max-w-xl rounded-[28px] p-6 sm:p-8 animate-glass-in">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-sky-400 to-teal-400 text-[#04101D] flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.4)]">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">إعداد مكتبتك لأول مرة</h1>
            <p className="text-xs sm:text-sm text-slate-300">
              أدخل بيانات المكتبة لتوليد رابطك الخاص وباركود QR فوراً
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              اسم المكتبة أو المطبعة <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: مكتبة النور الجامعية"
              maxLength={80}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-sky-300" />
                  رقم الهاتف
                </span>
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0770 000 0000"
                maxLength={30}
                className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px] text-right"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">العملة</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px]"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} className="bg-[#091B2C] text-white">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-teal-300" />
                عنوان المكتبة
              </span>
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="مثال: قرب كلية الهندسة - البوابة الرئيسية"
              maxLength={120}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-sky-300" />
                الاسم المختصر للرابط (إنجليزي فقط) <span className="text-rose-400">*</span>
              </span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                setSlugStatus('idle');
              }}
              onBlur={handleSlugBlur}
              placeholder="alnoor-print"
              maxLength={48}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px]"
              required
            />
            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400 ltr-isolate truncate">
                k9rde.github.io/webmaktabati/?shop=<strong className="text-sky-300">{previewSlug}</strong>
              </span>
              {slugStatus === 'checking' && <span className="text-slate-400">جاري التحقق...</span>}
              {slugStatus === 'ok' && (
                <span className="text-teal-300 inline-flex items-center gap-1 whitespace-nowrap">
                  <CheckCircle2 className="h-3.5 w-3.5" /> متاح
                </span>
              )}
              {slugStatus === 'taken' && (
                <span className="text-rose-300 whitespace-nowrap">مستخدم مسبقاً</span>
              )}
            </div>
          </div>

          <ShopImagePicker
            value={logoUrl}
            onChange={setLogoUrl}
            label="صورة المحل أو شعار المكتبة (اختياري)"
          />

          {error && (
            <div className="rounded-2xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="btn-glass-primary flex-1 rounded-2xl py-3.5 px-6 text-sm flex items-center justify-center gap-2 min-h-[52px] cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إنشاء المكتبة وتوليد الباركود</span>
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="btn-glass-secondary rounded-2xl py-3.5 px-5 text-sm min-h-[52px] cursor-pointer"
              >
                رجوع
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
