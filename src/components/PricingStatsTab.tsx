import React, { useMemo, useState } from 'react';
import { Banknote, Check, Clock, FileText, ShoppingBag, TrendingUp } from 'lucide-react';
import { PrintOrder, Shop, ShopPricing } from '../types';
import { calculateOrderPrice, formatPrice } from '../lib/pricing';
import { GlassSwitch, PriceChip } from './GlassUI';

interface Props {
  shop: Shop;
  orders: PrintOrder[];
  onSavePricing: (data: {
    pricing: ShopPricing;
    workingHours: string;
    isOpen: boolean;
  }) => Promise<void>;
  onTapSound: () => void;
}

type PeriodKey = 'today' | 'week' | 'month';

export const PricingStatsTab: React.FC<Props> = ({
  shop,
  orders,
  onSavePricing,
  onTapSound,
}) => {
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [pricing, setPricing] = useState<ShopPricing>(shop.pricing);
  const [workingHours, setWorkingHours] = useState(shop.workingHours);
  const [isOpen, setIsOpen] = useState(shop.isOpen);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = startOfToday - 29 * 24 * 60 * 60 * 1000;
    const cutoff =
      period === 'today' ? startOfToday : period === 'week' ? startOfWeek : startOfMonth;

    const subset = orders.filter((o) => new Date(o.createdAt).getTime() >= cutoff);
    const totalOrders = subset.length;
    const totalPages = subset.reduce((acc, o) => acc + o.pagesCount * o.copies, 0);
    const totalRevenue = subset.reduce((acc, o) => acc + o.totalPrice, 0);

    return { totalOrders, totalPages, totalRevenue };
  }, [orders, period]);

  const sampleExample = useMemo(
    () =>
      calculateOrderPrice({
        pricing,
        pagesCount: 20,
        copies: 1,
        colorMode: 'bw',
        duplex: true,
        binding: true,
      }),
    [pricing]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onTapSound();
    setSaving(true);
    try {
      await onSavePricing({ pricing, workingHours, isOpen });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const updateNumber = (key: keyof ShopPricing, val: string) => {
    const num = Math.max(0, Number(val) || 0);
    setPricing((prev) => ({ ...prev, [key]: num }));
  };

  const periods: { key: PeriodKey; label: string }[] = [
    { key: 'today', label: 'اليوم' },
    { key: 'week', label: 'هذا الأسبوع' },
    { key: 'month', label: 'هذا الشهر' },
  ];

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-0.5">الأسعار والإحصائيات</h2>
          <p className="text-xs sm:text-sm text-slate-300">تابع أداء مكتبتك وحدّث التسعيرة مباشرة للزبائن</p>
        </div>

        <div className="flex items-center gap-1.5 glass-surface-soft rounded-full p-1">
          {periods.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                onTapSound();
                setPeriod(p.key);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all min-h-[36px] whitespace-nowrap cursor-pointer ${
                period === p.key
                  ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="glass-surface rounded-[24px] p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-300 font-semibold">عدد الطلبات</span>
            <ShoppingBag className="h-5 w-5 text-sky-300" />
          </div>
          <p className="text-3xl font-extrabold text-white tabular-nums">{stats.totalOrders}</p>
        </div>

        <div className="glass-surface rounded-[24px] p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-300 font-semibold">الصفحات المطبوعة</span>
            <FileText className="h-5 w-5 text-teal-300" />
          </div>
          <p className="text-3xl font-extrabold text-white tabular-nums">
            {stats.totalPages.toLocaleString('en-US')}
          </p>
        </div>

        <div className="glass-surface rounded-[24px] p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-300 font-semibold">إجمالي الأرباح</span>
            <TrendingUp className="h-5 w-5 text-cyan-300" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-sky-200 tabular-nums ltr-isolate text-right">
            {formatPrice(stats.totalRevenue, shop.currency)}
          </p>
        </div>
      </div>

      {/* Pricing Editor Form */}
      <form onSubmit={handleSave} className="glass-surface rounded-[26px] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-base font-bold text-white">استقبال الطلبات الآن</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isOpen
                ? 'المكتبة مفتوحة وتستقبل طلبات الطلاب عبر الباركود'
                : 'المكتبة مغلقة مؤقتاً ولا يمكن للطلاب إرسال طلبات جديدة'}
            </p>
          </div>
          <GlassSwitch
            checked={isOpen}
            onChange={(next) => {
              onTapSound();
              setIsOpen(next);
            }}
            label="حالة استقبال الطلبات"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              عادي وجه واحد ({shop.currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={pricing.bwSingle}
              onChange={(e) => updateNumber('bwSingle', e.target.value)}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm font-bold tabular-nums min-h-[48px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              عادي وجهين ({shop.currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={pricing.bwDouble}
              onChange={(e) => updateNumber('bwDouble', e.target.value)}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm font-bold tabular-nums min-h-[48px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              ملون وجه واحد ({shop.currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={pricing.colorSingle}
              onChange={(e) => updateNumber('colorSingle', e.target.value)}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm font-bold tabular-nums min-h-[48px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              ملون وجهين ({shop.currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={pricing.colorDouble}
              onChange={(e) => updateNumber('colorDouble', e.target.value)}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm font-bold tabular-nums min-h-[48px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              غلاف تجليد للنسخة ({shop.currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={pricing.bindingFee}
              onChange={(e) => updateNumber('bindingFee', e.target.value)}
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm font-bold tabular-nums min-h-[48px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-sky-300" />
                ساعات العمل
              </span>
            </label>
            <input
              type="text"
              value={workingHours}
              onChange={(e) => setWorkingHours(e.target.value)}
              maxLength={120}
              placeholder="يومياً 8:00 ص – 6:00 م"
              className="input-glass w-full rounded-2xl px-4 py-3 text-sm min-h-[48px]"
            />
          </div>
        </div>

        {/* Live Pricing Example */}
        <div className="glass-surface-soft rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Banknote className="h-5 w-5 text-teal-300 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-white">مثال حي لحساب السعر</p>
              <p className="text-[11px] text-slate-300 mt-0.5">
                ملزمة 20 صفحة · {sampleExample.description}
              </p>
            </div>
          </div>
          <PriceChip amount={sampleExample.totalPrice} currency={shop.currency} size="md" />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-glass-primary w-full sm:w-auto rounded-2xl px-8 py-3 text-sm inline-flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
        >
          {savedFlag && <Check className="h-4 w-4" />}
          {saving ? 'جاري الحفظ...' : savedFlag ? 'تم تحديث التسعيرة بنجاح' : 'حفظ التسعيرة وساعات العمل'}
        </button>
      </form>
    </div>
  );
};
