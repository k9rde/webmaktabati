import React, { useState } from 'react';
import { Check, Palette, Printer } from 'lucide-react';
import { Shop, ShopPrinters } from '../types';

interface Props {
  shop: Shop;
  onSavePrinters: (printers: ShopPrinters) => Promise<void>;
  onTapSound: () => void;
}

export const PrintersTab: React.FC<Props> = ({ shop, onSavePrinters, onTapSound }) => {
  const [printers, setPrinters] = useState<ShopPrinters>(shop.printers);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [testMode, setTestMode] = useState<'bw' | 'color' | null>(null);

  React.useEffect(() => {
    const onAfterPrint = () => setTestMode(null);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onTapSound();
    setSaving(true);
    try {
      await onSavePrinters(printers);
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleTestPrint = (mode: 'bw' | 'color') => {
    onTapSound();
    setTestMode(mode);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="no-print">
        <h2 className="text-xl sm:text-2xl font-bold text-white mb-1">الطابعات والطباعة المباشرة</h2>
        <p className="text-xs sm:text-sm text-slate-300">
          حدّد أسماء طابعات الأبيض وأسود والألوان لاختيار الطابعة المناسبة عبر AirPrint أو طابعات الشبكة
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
        {/* B&W Printer */}
        <div className="glass-surface rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-slate-200/12 border border-white/20 flex items-center justify-center text-slate-100">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">طابعة الأبيض وأسود</h3>
              <p className="text-[11px] text-slate-400">للملازم والمستندات العادية</p>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">اسم الطابعة</label>
            <input
              type="text"
              value={printers.bwName}
              onChange={(e) => setPrinters((p) => ({ ...p, bwName: e.target.value }))}
              maxLength={100}
              placeholder="مثال: HP LaserJet Pro M404"
              className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[46px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">وصف أو ملاحظات</label>
            <input
              type="text"
              value={printers.bwNote}
              onChange={(e) => setPrinters((p) => ({ ...p, bwNote: e.target.value }))}
              maxLength={200}
              placeholder="A4 / ليزر سريع / وجهين"
              className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[46px]"
            />
          </div>

          <button
            type="button"
            onClick={() => handleTestPrint('bw')}
            className="btn-glass-secondary w-full rounded-2xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-sky-300" />
            طباعة تجريبية (AirPrint)
          </button>
        </div>

        {/* Color Printer */}
        <div className="glass-surface rounded-[24px] p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-sky-400/20 to-teal-400/20 border border-cyan-300/35 flex items-center justify-center text-teal-300">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">طابعة الألوان</h3>
              <p className="text-[11px] text-slate-400">للعروض والتقارير والصور</p>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">اسم الطابعة</label>
            <input
              type="text"
              value={printers.colorName}
              onChange={(e) => setPrinters((p) => ({ ...p, colorName: e.target.value }))}
              maxLength={100}
              placeholder="مثال: Epson EcoTank L3250"
              className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[46px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">وصف أو ملاحظات</label>
            <input
              type="text"
              value={printers.colorNote}
              onChange={(e) => setPrinters((p) => ({ ...p, colorNote: e.target.value }))}
              maxLength={200}
              placeholder="A4 / دقة عالية للألوان"
              className="input-glass w-full rounded-2xl px-3.5 py-2.5 text-sm min-h-[46px]"
            />
          </div>

          <button
            type="button"
            onClick={() => handleTestPrint('color')}
            className="btn-glass-secondary w-full rounded-2xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
          >
            <Palette className="h-4 w-4 text-teal-300" />
            طباعة تجريبية ملونة (AirPrint)
          </button>
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="btn-glass-primary w-full sm:w-auto rounded-2xl px-8 py-3 text-sm inline-flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
          >
            {savedFlag ? <Check className="h-4 w-4" /> : null}
            {saving ? 'جاري الحفظ...' : savedFlag ? 'تم حفظ إعدادات الطابعات' : 'حفظ إعدادات الطابعات'}
          </button>
        </div>
      </form>

      {/* AirPrint test sheet */}
      {testMode && (
        <div className="print-only print-ticket" dir="rtl">
          <h1 style={{ fontSize: 26, fontWeight: 800, textAlign: 'center' }}>
            صفحة اختبار الطباعة — {shop.name}
          </h1>
          <hr style={{ margin: '14px 0', borderColor: '#94a3b8' }} />
          <p style={{ fontSize: 16 }}>
            <strong>الطابعة:</strong>{' '}
            {testMode === 'color' ? printers.colorName : printers.bwName}
          </p>
          <p style={{ fontSize: 14, color: '#475569' }}>
            {testMode === 'color' ? printers.colorNote : printers.bwNote}
          </p>
          {testMode === 'color' && (
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
              <div style={{ flex: 1, height: 36, background: '#38BDF8', borderRadius: 8 }} />
              <div style={{ flex: 1, height: 36, background: '#2DD4BF', borderRadius: 8 }} />
              <div style={{ flex: 1, height: 36, background: '#F59E0B', borderRadius: 8 }} />
              <div style={{ flex: 1, height: 36, background: '#F43F5E', borderRadius: 8 }} />
            </div>
          )}
          <p style={{ marginTop: 24, fontSize: 12, color: '#64748b' }}>
            تمت الطباعة بنجاح من تطبيق «مكتبتي» عبر AirPrint / المتصفح.
          </p>
        </div>
      )}
    </div>
  );
};
