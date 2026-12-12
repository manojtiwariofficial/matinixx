import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'An unexpected rendering error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        message = `Database ${parsed.operationType || 'request'} failed (${parsed.path || 'unknown'}): ${parsed.error}`;
      }
    } catch {
      // Standard error message
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('MATINIXX ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#000000] text-[#ECEEF0] flex flex-col items-center justify-center px-6 py-12">
          <img
            src="/assets/aistudio/logo_matinixx.png"
            alt="MATINIXX"
            width={2172}
            height={724}
            className="h-12 w-auto object-contain mb-6 select-none drop-shadow-[0_2px_12px_rgba(216,0,108,0.3)]"
          />
          <div className="max-w-md w-full bg-[#111115] border border-white/10 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-[#D8006C]/25 text-[#FF3B9A] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold font-display mb-2">Something went wrong</h1>
            <p className="text-sm text-zinc-400 mb-6 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-semibold text-sm hover:bg-[#F20A7E] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Reload MATINIXX
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
