import React from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error): void {
    console.error('Billio ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="obsidian-emerald-card flex min-h-screen flex-col items-center justify-center px-6 text-center text-white">
          <h1 className="text-xl font-semibold tracking-[-0.02em]">Something went wrong</h1>
          <p className="mt-2 max-w-xs text-xs text-zinc-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#D1FADF] px-5 py-3 text-xs font-semibold text-[#09090B]"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Reload Billio
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
