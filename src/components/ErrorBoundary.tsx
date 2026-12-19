import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App crashed:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-[#050B16] to-[#091B2C] text-slate-100"
        >
          <div className="glass-surface-elevated w-full max-w-md rounded-[28px] p-7 text-center animate-glass-in">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-300">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <h1 className="text-xl font-bold text-white mb-2">تعذّر عرض هذه الشاشة</h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              حدث خلل مؤقت أثناء تشغيل التطبيق. بياناتك المحلية وملفاتك محفوظة بأمان.
            </p>
            {this.state.message && (
              <div className="mb-6 rounded-2xl bg-black/30 border border-white/10 p-3 text-xs text-slate-400 ltr-isolate break-words max-h-24 overflow-auto">
                {this.state.message}
              </div>
            )}
            <button
              onClick={this.handleReload}
              className="btn-glass-primary w-full py-3.5 px-6 rounded-2xl flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              إعادة تشغيل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
