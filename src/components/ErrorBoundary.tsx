import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCw, AlertTriangle } from 'lucide-react';
import { FrostedSnowflake } from './FrostHubLogo';
import { BorderBeam } from './magicui/border-beam';
import { Button } from './ui/button';

interface Props {
  children: ReactNode;
  fallback?: () => ReactNode;
  onError?: (error: Error) => void;
  resetKey?: string | number;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: undefined });
    }
  }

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
    console.error('[Frosted render error]', error, errorInfo);
    this.props.onError?.(error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback();
      return (
        <main
          role="alert"
          className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] text-slate-900 dark:text-white flex items-center justify-center p-6"
        >
          <section className="frost-modal frost-float-in relative max-w-md w-full rounded-3xl p-7 text-center overflow-hidden">
            <BorderBeam size={140} duration={12} borderWidth={1.2} />
            <div className="flex items-center justify-center gap-2 mb-4 text-zinc-900 dark:text-white">
              <div className="w-11 h-11 rounded-2xl bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center">
                <FrostedSnowflake className="w-6 h-6" />
              </div>
              <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Frosted hit an unexpected hiccup. You can recover below without restarting.
            </p>
            {this.state.error?.message && (
              <pre className="mt-4 max-h-28 overflow-auto rounded-xl bg-black/[0.04] dark:bg-black/40 p-3 text-xs text-left text-rose-600 dark:text-rose-200 whitespace-pre-wrap">
                {this.state.error.message}
              </pre>
            )}
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => this.setState({ hasError: false, error: undefined })}
                className="rounded-full h-10 px-5"
              >
                Try again
              </Button>
              <Button
                type="button"
                onClick={this.handleReload}
                className="rounded-full h-10 px-5 gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Reload
              </Button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
