import React from 'react';
import { Lock, ShieldCheck, Trash2, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const PrivacyModal: React.FC<Props> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="glass-surface-elevated w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-[28px] p-6 pb-safe animate-glass-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-cyan-400/15 border border-cyan-300/30 flex items-center justify-center text-sky-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-bold text-white">سياسة الخصوصية</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="h-10 w-10 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-200 leading-relaxed">
          <div className="glass-surface-soft rounded-2xl p-4 flex items-start gap-3">
            <Lock className="h-5 w-5 text-sky-300 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-white mb-1">حماية خصوصية الطلاب وأصحاب المكتبات</h3>
              <p className="text-slate-300 text-xs leading-relaxed">
                لا يستطيع أي مستخدم غير صاحب المكتبة المسجّل الاطلاع على أسماء الطلاب، أرقام هواتفهم،
                الملاحظات، أو الملفات المرفوعة. صفحة التتبع الخاصة بالزبون تعرض رقم الطلب وحالة الطباعة فقط.
              </p>
            </div>
          </div>

          <div className="glass-surface-soft rounded-2xl p-4 flex items-start gap-3">
            <Trash2 className="h-5 w-5 text-teal-300 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-white mb-1">حذف تلقائي للملفات بعد 7 أيام</h3>
              <p className="text-slate-300 text-xs leading-relaxed">
                تُوسم جميع الملفات المرفوعة للطباعة بتاريخ انتهاء تلقائي مدته 7 أيام لتنظيفها وحماية
                خصوصية المستندات الجامعية، ويمكن لصاحب المكتبة تصفير الطلبات في أي وقت بضغطة واحدة.
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            في وضع «الدخول كضيف»، تُحفظ جميع الإعدادات والطلبات والملفات محلياً على جهازك فقط عبر
            <span className="ltr-isolate mx-1">localStorage / IndexedDB</span> ولا يتم بيع أي بيانات أو
            مشاركتها مع أي طرف ثالث.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="btn-glass-primary w-full mt-6 py-3 rounded-2xl text-sm cursor-pointer min-h-[46px]"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
};
