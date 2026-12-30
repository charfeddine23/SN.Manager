import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error) {
    // Surface error in devtools without swallowing silently
    console.error('S Manager ErrorBoundary:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        className="flex min-h-[100dvh] items-center justify-center p-6"
        style={{ backgroundColor: 'var(--office-bg)', color: 'var(--office-text)' }}
      >
        <div className="surface-card flex max-w-md flex-col items-center gap-4 p-8 text-center">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--status-danger-bg)', color: 'var(--status-danger)' }}
          >
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold">حدث خطأ غير متوقع / Unexpected Error</h1>
          <p className="text-sm" style={{ color: 'var(--office-muted)' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-primary"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة التشغيل / Reload</span>
          </button>
        </div>
      </div>
    );
  }
}
