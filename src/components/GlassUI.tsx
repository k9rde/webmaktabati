import React from 'react';
import { Banknote, FileCheck2, FolderOpen, PackageCheck, Printer } from 'lucide-react';
import { ORDER_STATUS_META, OrderStatus } from '../types';
import { formatPrice } from '../lib/pricing';

export const AmbientBackground: React.FC = () => (
  <div className="ambient-canvas no-print" aria-hidden="true">
    <div className="ambient-orb-cyan" />
    <div className="ambient-orb-teal" />
    <div className="ambient-orb-mid" />
  </div>
);

export const PriceChip: React.FC<{
  amount: number;
  currency?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ amount, currency = 'د.ع', size = 'sm' }) => {
  const sizeClasses =
    size === 'lg'
      ? 'px-3.5 py-2 text-base rounded-2xl gap-2'
      : size === 'md'
        ? 'px-3 py-1.5 text-sm rounded-xl gap-1.5'
        : 'px-2.5 py-1 text-xs rounded-xl gap-1.5';
  const iconClass = size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <span
      className={`inline-flex items-center font-bold tabular-nums whitespace-nowrap shrink-0 bg-cyan-400/12 border border-cyan-300/30 text-cyan-100 ${sizeClasses}`}
    >
      <Banknote className={`${iconClass} text-teal-300 shrink-0`} />
      <span className="ltr-isolate">{formatPrice(amount, currency)}</span>
    </span>
  );
};

const STEPS: { key: OrderStatus; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'received', icon: FileCheck2 },
  { key: 'printing', icon: FolderOpen },
  { key: 'ready', icon: Printer },
  { key: 'picked_up', icon: PackageCheck },
];

export const OrderProgressSteps: React.FC<{ status: OrderStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  const currentStep = ORDER_STATUS_META[status]?.step || 1;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-1">
        {STEPS.map((step, idx) => {
          const stepNum = idx + 1;
          const active = stepNum <= currentStep;
          const isCurrent = stepNum === currentStep;
          const Icon = step.icon;
          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center gap-1 min-w-0">
                <div
                  className={`flex items-center justify-center rounded-full border transition-all duration-200 ${
                    compact ? 'h-7 w-7' : 'h-10 w-10'
                  } ${
                    active
                      ? 'bg-gradient-to-br from-sky-400 to-teal-400 border-white/50 text-[#04101D]'
                      : 'bg-white/5 border-white/15 text-slate-400'
                  } ${isCurrent ? 'shadow-[0_0_16px_rgba(56,189,248,0.5)] scale-105' : ''}`}
                >
                  <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} />
                </div>
                <span
                  className={`text-center leading-tight max-w-[82px] ${
                    compact ? 'text-[9.5px] sm:text-[10px]' : 'text-[10.5px] sm:text-[11px]'
                  } ${active ? 'text-sky-100 font-semibold' : 'text-slate-400'}`}
                >
                  {compact
                    ? ORDER_STATUS_META[step.key].shortLabel
                    : ORDER_STATUS_META[step.key].label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`h-[2px] flex-1 rounded-full -mt-4 transition-colors duration-200 ${
                    stepNum < currentStep
                      ? 'bg-gradient-to-l from-sky-400 to-teal-400'
                      : 'bg-white/12'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

export const GlassSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-all duration-200 cursor-pointer ${
      checked
        ? 'bg-gradient-to-r from-sky-400 to-teal-400 border-white/40 shadow-[0_0_18px_rgba(56,189,248,0.45)]'
        : 'bg-white/10 border-white/20'
    }`}
  >
    <span
      className={`inline-block h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-200 ${
        checked ? '-translate-x-7' : '-translate-x-1'
      }`}
    />
  </button>
);

export const ToastBanner: React.FC<{
  message: string | null;
  type?: 'info' | 'success' | 'error';
  onClose: () => void;
}> = ({ message, type = 'success', onClose }) => {
  if (!message) return null;
  const tone =
    type === 'error'
      ? 'border-rose-400/40 bg-rose-950/85 text-rose-100'
      : type === 'info'
        ? 'border-sky-400/40 bg-slate-900/90 text-sky-100'
        : 'border-teal-400/40 bg-teal-950/85 text-teal-100';

  return (
    <div
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md pt-safe no-print animate-glass-in"
      role="status"
      onClick={onClose}
    >
      <div className={`rounded-2xl border backdrop-blur-xl px-4 py-3 text-sm font-semibold text-center shadow-2xl ${tone}`}>
        {message}
      </div>
    </div>
  );
};
