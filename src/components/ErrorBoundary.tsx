import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: () => ReactNode;
  onError?: (error: Error) => void;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const msg = String(error?.message || error || '');
    if (
      msg.includes('Hyper client') ||
      msg.includes('GoAway') ||
      msg.includes('Http2') ||
      msg.includes('libcurl-transport') ||
      msg.includes('epoxy-transport') ||
      msg.includes('wbindgen') ||
      msg.includes('sendrequest')
    ) {
      return { hasError: false };
    }
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const msg = String(error?.message || error || '');
    if (
      msg.includes('Hyper client') ||
      msg.includes('GoAway') ||
      msg.includes('Http2') ||
      msg.includes('libcurl-transport') ||
      msg.includes('epoxy-transport') ||
      msg.includes('wbindgen') ||
      msg.includes('sendrequest')
    ) {
      return;
    }
    console.error('[FrostHub render error]', error, errorInfo);
    this.props.onError?.(error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback();
      return (
        <main role="alert" className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-center p-6">
          <section className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 p-6 shadow-2xl">
            <h1 className="text-xl font-bold">FrostHub couldn’t start</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              The app hit a startup error. Reload the preview; if it persists, check the browser console for details.
            </p>
            {this.state.error?.message && (
              <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-slate-100 dark:bg-black/40 p-3 text-xs text-red-700 dark:text-red-200 whitespace-pre-wrap">
                {this.state.error.message}
              </pre>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500"
            >
              Reload app
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
