import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false, onAction }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          onAction?.();
          await install();
        }}
        className={
          compact
            ? 'btn-glass-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]'
            : 'btn-glass-primary w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm cursor-pointer min-h-[48px]'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            onAction?.();
            setShowIOSGuide(true);
          }}
          className={
            compact
              ? 'btn-glass-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]'
              : 'btn-glass-secondary w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold cursor-pointer min-h-[48px]'
          }
        >
          <Share className="h-4 w-4 shrink-0 text-sky-300" />
          <span>تثبيت على iPhone</span>
        </button>

        {showIOSGuide && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="glass-surface-elevated w-full max-w-sm rounded-[28px] p-6 pb-safe animate-glass-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-white">إضافة «مكتبتي» إلى الشاشة الرئيسية</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="h-10 w-10 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-3 text-sm text-slate-200 mb-6">
                <div className="glass-surface-soft rounded-2xl p-3.5 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-sky-400/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                    <Share className="h-5 w-5" />
                  </div>
                  <p>
                    1. اضغط على زر <strong>المشاركة</strong> في شريط Safari بالأسفل.
                  </p>
                </div>
                <div className="glass-surface-soft rounded-2xl p-3.5 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
                    <PlusSquare className="h-5 w-5" />
                  </div>
                  <p>
                    2. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn-glass-primary w-full py-3 rounded-2xl text-sm cursor-pointer min-h-[46px]"
              >
                حسناً، فهمت
              </button>
            </div>
          </div>,
          document.body
        )}
      </>
    );
  }

  return null;
};
