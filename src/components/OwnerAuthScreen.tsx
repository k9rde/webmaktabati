import React, { useState } from 'react';
import { Loader2, QrCode, Printer, Smartphone, UserCircle2 } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import maktabatiIcon from '../assets/images/maktabati_icon_1797695839362.jpg';
import printStudioBanner from '../assets/images/print_studio_banner_1797695840928.jpg';

interface Props {
  onGoogleLogin: () => Promise<void>;
  onGuestLogin: () => void;
  authError: string | null;
}

export const OwnerAuthScreen: React.FC<Props> = ({
  onGoogleLogin,
  onGuestLogin,
  authError,
}) => {
  const [loading, setLoading] = useState(false);

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await onGoogleLogin();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col justify-start lg:justify-center items-center p-4 sm:p-6 pb-10 pt-safe relative z-10 overflow-x-clip">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch my-auto">
        {/* Visual Brand Panel */}
        <div className="lg:col-span-7 glass-surface rounded-[28px] overflow-hidden flex flex-col animate-glass-in">
          <div className="relative h-44 sm:h-64 lg:h-72 overflow-hidden">
            <img
              src={printStudioBanner}
              alt="مكتبتي لإدارة طلبات الطباعة الجامعية"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06101F] via-[#06101F]/45 to-transparent" />
            <div className="absolute bottom-3.5 right-4 left-4 flex items-center gap-3">
              <img
                src={maktabatiIcon}
                alt="أيقونة مكتبتي"
                referrerPolicy="no-referrer"
                className="h-12 w-12 sm:h-16 sm:w-16 rounded-[16px] sm:rounded-[18px] border border-white/30 shadow-2xl shrink-0 object-cover"
              />
              <div className="min-w-0">
                <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight truncate">مكتبتي</h1>
                <p className="text-xs sm:text-sm text-sky-200/90 leading-snug">نظام إدارة طلبات الطباعة الجامعية والمطابع</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between gap-5">
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              استقبل ملفات الطلاب لحظياً عبر باركود <span className="ltr-isolate font-semibold text-sky-300">QR</span> خاص بمكتبتك،
              احسب السعر تلقائياً حسب تسعيرتك، وتابع كل طلب من وصول الملف حتى الاستلام مع طباعة مباشرة عبر
              <span className="ltr-isolate mx-1 font-semibold text-teal-300">AirPrint</span>.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="glass-surface-soft rounded-2xl p-3.5">
                <QrCode className="h-5 w-5 text-sky-300 mb-2" />
                <p className="font-bold text-white mb-0.5">رابط وباركود خاص</p>
                <p className="text-slate-400">يمسحه الطالب بدون تثبيت أي تطبيق</p>
              </div>
              <div className="glass-surface-soft rounded-2xl p-3.5">
                <Printer className="h-5 w-5 text-teal-300 mb-2" />
                <p className="font-bold text-white mb-0.5">توافق كامل مع iPhone</p>
                <p className="text-slate-400">تطبيق PWA وطباعة AirPrint مباشرة</p>
              </div>
              <div className="glass-surface-soft rounded-2xl p-3.5">
                <Smartphone className="h-5 w-5 text-cyan-300 mb-2" />
                <p className="font-bold text-white mb-0.5">تتبع لحظي وآمن</p>
                <p className="text-slate-400">حماية بيانات الطلاب وترقيم تسلسلي</p>
              </div>
            </div>
          </div>
        </div>

        {/* Sign-in Gate Card */}
        <div className="lg:col-span-5 glass-surface-elevated rounded-[28px] p-6 sm:p-8 flex flex-col justify-center animate-glass-in">
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">بوابة صاحب المكتبة</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              سجّل دخولك لمزامنة الطلبات لحظياً عبر السحابة، أو جرّب التطبيق محلياً فوراً كضيف.
            </p>
          </div>

          {authError && (
            <div className="mb-4 rounded-2xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200 leading-relaxed">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="btn-glass-primary w-full rounded-2xl py-3.5 px-5 flex items-center justify-center gap-2.5 text-sm min-h-[52px] cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                  <path
                    fill="#04101D"
                    d="M21.35 11.1H12v3.2h5.35c-.25 1.5-1.75 4.4-5.35 4.4-3.22 0-5.85-2.67-5.85-5.95S8.78 6.8 12 6.8c1.84 0 3.07.78 3.77 1.46l2.57-2.48C16.7 4.24 14.56 3.3 12 3.3 7.03 3.3 3 7.33 3 12.3s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.59-.06-1.04-.15-1.4z"
                  />
                </svg>
              )}
              <span>المتابعة بحساب Google</span>
            </button>

            <button
              type="button"
              onClick={onGuestLogin}
              className="btn-glass-secondary w-full rounded-2xl py-3.5 px-5 flex items-center justify-center gap-2 text-sm font-semibold min-h-[52px] cursor-pointer"
            >
              <UserCircle2 className="h-5 w-5 text-sky-300" />
              <span>الدخول كضيف (بدون حساب)</span>
            </button>
          </div>

          <p className="mt-4 text-xs text-slate-400 leading-relaxed text-center">
            وضع الضيف يحفظ جميع بياناتك محلياً على الجهاز مع إمكانية ربط حساب Google لاحقاً دون فقدان أي طلب.
          </p>

          <div className="mt-6 pt-5 border-t border-white/10">
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </div>
  );
};
