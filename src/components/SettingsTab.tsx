import React, { useState } from 'react';
import {
  Bell,
  Check,
  LogOut,
  ShieldCheck,
  Sliders,
  Store,
  Trash2,
  UserCheck,
  Vibrate,
  Volume2,
} from 'lucide-react';
import { AppPreferences, Shop } from '../types';
import { DeveloperContactCard } from './DeveloperContactCard';
import { GlassSwitch } from './GlassUI';
import { PrivacyModal } from './PrivacyModal';
import { PWAInstallButton } from './PWAInstallButton';
import { ShopImagePicker } from './ShopImagePicker';

interface Props {
  shop: Shop;
  prefs: AppPreferences;
  isGuest: boolean;
  userEmail: string | null;
  onSaveShopProfile: (patch: {
    name: string;
    phone: string;
    location: string;
    logoUrl: string;
  }) => Promise<void>;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onLinkGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClearLocal: () => void;
  onTapSound: () => void;
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const SettingsTab: React.FC<Props> = ({
  shop,
  prefs,
  isGuest,
  userEmail,
  onSaveShopProfile,
  onUpdatePrefs,
  onLinkGoogle,
  onSignOut,
  onClearLocal,
  onTapSound,
  onNotify,
}) => {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [linking, setLinking] = useState(false);
  const [profileName, setProfileName] = useState(shop.name);
  const [profilePhone, setProfilePhone] = useState(shop.phone);
  const [profileLocation, setProfileLocation] = useState(shop.location);
  const [profileLogo, setProfileLogo] = useState(shop.logoUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) {
      onNotify('يرجى كتابة اسم المكتبة.', 'error');
      return;
    }
    onTapSound();
    setSavingProfile(true);
    try {
      await onSaveShopProfile({
        name: profileName.trim(),
        phone: profilePhone.trim(),
        location: profileLocation.trim(),
        logoUrl: profileLogo.trim(),
      });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLink = async () => {
    onTapSound();
    setLinking(true);
    try {
      await onLinkGoogle();
    } finally {
      setLinking(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-white mb-0.5">الإعدادات</h2>
        <p className="text-xs sm:text-sm text-slate-300">خصّص بيانات مكتبتك والمظهر الزجاجي والأصوات والحساب</p>
      </div>

      {/* Edit Shop Profile */}
      <form onSubmit={handleSaveProfile} className="glass-surface rounded-[24px] p-5 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <Store className="h-5 w-5 text-sky-300" />
          <h3 className="text-sm font-bold text-white">تعديل بيانات المكتبة</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">اسم المكتبة</label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              maxLength={80}
              className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[44px]"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">رقم الهاتف</label>
            <input
              type="tel"
              dir="ltr"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              maxLength={30}
              className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[44px] text-right"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] text-slate-300 mb-1">الموقع داخل الجامعة</label>
          <input
            type="text"
            value={profileLocation}
            onChange={(e) => setProfileLocation(e.target.value)}
            maxLength={120}
            className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[44px]"
          />
        </div>
        <ShopImagePicker
          value={profileLogo}
          onChange={setProfileLogo}
          label="صورة المحل أو شعار المكتبة (اختياري)"
        />
        <button
          type="submit"
          disabled={savingProfile}
          className="btn-glass-primary rounded-2xl px-6 py-2.5 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
        >
          {profileSaved && <Check className="h-4 w-4" />}
          {savingProfile ? 'جاري الحفظ...' : profileSaved ? 'تم حفظ البيانات' : 'حفظ بيانات المكتبة'}
        </button>
      </form>

      {/* Appearance & Glass Opacity Slider */}
      <div className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Sliders className="h-5 w-5 text-sky-300" />
          <h3 className="text-sm font-bold text-white">المظهر والتحكم بشفافية الزجاج</h3>
        </div>
        <div>
          <div className="flex items-center justify-between text-xs mb-2.5">
            <span className="text-slate-300">شفافية البطاقات الزجاجية</span>
            <span className="font-bold text-sky-300 tabular-nums ltr-isolate">
              {Math.round(prefs.glassOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.35}
            max={0.88}
            step={0.01}
            value={prefs.glassOpacity}
            onChange={(e) => onUpdatePrefs({ glassOpacity: parseFloat(e.target.value) })}
            className="glass-slider"
            aria-label="شفافية الزجاج"
          />
        </div>
      </div>

      {/* Sound & Haptics */}
      <div className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Volume2 className="h-5 w-5 text-teal-300 shrink-0" />
            <div>
              <p className="text-sm font-bold text-white">المؤثرات الصوتية التفاعلية</p>
              <p className="text-[11px] text-slate-400">أصوات النقر والنجاح الخفيفة</p>
            </div>
          </div>
          <GlassSwitch
            checked={prefs.soundEnabled}
            onChange={(v) => onUpdatePrefs({ soundEnabled: v })}
            label="تفعيل المؤثرات الصوتية"
          />
        </div>

        <div className="h-px bg-white/10" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-sky-300 shrink-0" />
            <div>
              <p className="text-sm font-bold text-white">تنبيه صوتي عند وصول طلب جديد</p>
              <p className="text-[11px] text-slate-400">يُطلق رنيناً فورياً لحظة استلام ملف جديد</p>
            </div>
          </div>
          <GlassSwitch
            checked={prefs.newOrderAlertEnabled}
            onChange={(v) => onUpdatePrefs({ newOrderAlertEnabled: v })}
            label="تنبيه الطلبات الجديدة"
          />
        </div>

        <div className="h-px bg-white/10" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Vibrate className="h-5 w-5 text-cyan-300 shrink-0" />
            <div>
              <p className="text-sm font-bold text-white">الاهتزاز الخفيف (Haptics)</p>
              <p className="text-[11px] text-slate-400">استجابة لمسية على الأجهزة الداعمة</p>
            </div>
          </div>
          <GlassSwitch
            checked={prefs.hapticsEnabled}
            onChange={(v) => onUpdatePrefs({ hapticsEnabled: v })}
            label="تفعيل الاهتزاز"
          />
        </div>
      </div>

      {/* Account Management */}
      <div className="glass-surface rounded-[24px] p-5 space-y-3.5">
        <div className="flex items-center gap-3">
          <UserCheck className="h-5 w-5 text-sky-300 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">
              {isGuest ? 'أنت تعمل في وضع الضيف (محلي)' : 'حساب Google مرتبط'}
            </p>
            <p className="text-xs text-slate-400 truncate ltr-isolate text-right">
              {isGuest
                ? 'اربط حساب Google لمزامنة طلباتك عبر السحابة دون فقدان بياناتك'
                : userEmail || 'مرتبط بالسحابة'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {isGuest && (
            <button
              type="button"
              disabled={linking}
              onClick={handleLink}
              className="btn-glass-primary flex-1 rounded-2xl py-2.5 px-4 text-xs sm:text-sm min-h-[44px] cursor-pointer"
            >
              {linking ? 'جاري الربط...' : 'ربط حساب Google الآن'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onTapSound();
              onSignOut();
            }}
            className="btn-glass-secondary rounded-2xl py-2.5 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 min-h-[44px] cursor-pointer"
          >
            <LogOut className="h-4 w-4 text-rose-300" />
            تسجيل الخروج
          </button>
        </div>
      </div>

      {/* PWA Install inside Settings */}
      <PWAInstallButton onAction={onTapSound} />

      {/* Local Data Cleanup */}
      <div className="glass-surface rounded-[24px] p-5">
        <button
          type="button"
          onClick={() => {
            onTapSound();
            setConfirmClear(true);
          }}
          className="w-full rounded-2xl py-2.5 px-4 text-xs font-semibold border border-rose-400/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20 inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer transition-colors"
        >
          <Trash2 className="h-4 w-4" />
          مسح البيانات المحلية
        </button>
      </div>

      {/* Privacy Policy */}
      <button
        type="button"
        onClick={() => {
          onTapSound();
          setPrivacyOpen(true);
        }}
        className="glass-surface w-full rounded-[24px] p-4 flex items-center justify-between text-right hover:border-sky-300/35 transition-colors cursor-pointer min-h-[56px]"
      >
        <span className="inline-flex items-center gap-2.5 text-sm font-bold text-white">
          <ShieldCheck className="h-5 w-5 text-teal-300" />
          سياسة الخصوصية وحذف الملفات التلقائي
        </span>
        <span className="text-xs text-sky-300">عرض</span>
      </button>

      {/* Mandatory Bottom Developer Contact Card */}
      <DeveloperContactCard onTap={onTapSound} />

      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />

      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setConfirmClear(false)}
        >
          <div
            className="glass-surface-elevated w-full max-w-sm rounded-[28px] p-6 text-center animate-glass-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-white mb-2">مسح البيانات المحلية؟</h3>
            <p className="text-xs text-slate-300 leading-relaxed mb-5">
              سيتم حذف الملفات والطلبات المخزنة محلياً على هذا الجهاز (لا يؤثر على بيانات السحابة المرتبطة بـ Google).
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClearLocal();
                  setConfirmClear(false);
                }}
                className="flex-1 rounded-2xl py-3 bg-rose-500 text-white text-sm font-bold min-h-[44px] cursor-pointer"
              >
                مسح
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="btn-glass-secondary rounded-2xl py-3 px-5 text-sm min-h-[44px] cursor-pointer"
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
