import React from 'react';

interface Props {
  onTap?: () => void;
}

export const DeveloperContactCard: React.FC<Props> = ({ onTap }) => {
  return (
    <div className="glass-surface rounded-[24px] p-5 text-right">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-sky-300">للتواصل مع المطور</h3>
        <span className="text-xs text-slate-400 ltr-isolate">k9rde</span>
      </div>

      {/* App Store / Play Store style side-by-side icons: WhatsApp (left) & Instagram (right) */}
      <div dir="ltr" className="flex items-center justify-center gap-5 py-1">
        <a
          href="https://wa.me/9647746088000"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onTap}
          aria-label="WhatsApp"
          className="group flex flex-col items-center gap-2 transition-transform duration-150 active:scale-95 hover:-translate-y-0.5"
        >
          <div
            className="h-[68px] w-[68px] rounded-[18px] flex items-center justify-center border border-emerald-400/50 transition-all"
            style={{
              background: 'linear-gradient(145deg, #25D366 0%, #128C7E 100%)',
              boxShadow:
                '0 10px 26px -8px rgba(37, 211, 102, 0.55), inset 0 1px 0 0 rgba(255,255,255,0.45)',
            }}
          >
            <svg viewBox="0 0 32 32" className="h-9 w-9 fill-white" aria-hidden="true">
              <path d="M16.01 4C9.39 4 4 9.38 4 16c0 2.11.55 4.18 1.6 6L4 28l6.17-1.58A11.96 11.96 0 0 0 16.01 28C22.63 28 28 22.62 28 16S22.63 4 16.01 4zm0 21.82a9.8 9.8 0 0 1-5-1.37l-.36-.21-3.66.94.98-3.57-.23-.37A9.8 9.8 0 0 1 6.2 16c0-5.41 4.4-9.82 9.81-9.82 5.41 0 9.82 4.41 9.82 9.82 0 5.41-4.41 9.82-9.82 9.82zm5.39-7.35c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.88.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
            </svg>
          </div>
          <span className="text-[11px] font-medium text-emerald-300">WhatsApp</span>
        </a>

        <a
          href="https://instagram.com/0nusn"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onTap}
          aria-label="Instagram"
          className="group flex flex-col items-center gap-2 transition-transform duration-150 active:scale-95 hover:-translate-y-0.5"
        >
          <div
            className="h-[68px] w-[68px] rounded-[18px] flex items-center justify-center border border-pink-400/50 transition-all"
            style={{
              background:
                'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
              boxShadow:
                '0 10px 26px -8px rgba(214, 36, 159, 0.55), inset 0 1px 0 0 rgba(255,255,255,0.45)',
            }}
          >
            <svg viewBox="0 0 32 32" className="h-9 w-9 fill-none stroke-white" strokeWidth="2.4" aria-hidden="true">
              <rect x="6" y="6" width="20" height="20" rx="5.5" />
              <circle cx="16" cy="16" r="4.6" />
              <circle cx="22.1" cy="9.9" r="1.2" className="fill-white stroke-none" />
            </svg>
          </div>
          <span className="text-[11px] font-medium text-pink-300">Instagram</span>
        </a>
      </div>

      <p className="mt-3 text-center text-[11px] text-slate-400 ltr-isolate">
        +9647746088000 · @0nusn
      </p>
    </div>
  );
};
