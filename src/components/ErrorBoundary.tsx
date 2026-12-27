import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCw, AlertTriangle } from 'lucide-react';
import { FrostedSnowflake } from './FrostHubLogo';
import { MovingBorderFrame } from './aceternity';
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
          className="min-h-screen bg-[var(--background)] text-[var(--foreground)] flex items-center justify-center p-6"
        >
          <MovingBorderFrame
            duration={10}
            borderWidth={1}
            className="max-w-md w-full rounded-2xl shadow-2xl"
            innerClassName="rounded-[15px] bg-[var(--card)] p-7 text-center"
          >
            <div className="flex items-center justify-center gap-2 mb-4 text-[var(--foreground)]">
              <div className="w-11 h-11 rounded-xl bg-[var(--secondary)] flex items-center justify-center">
                <FrostedSnowflake className="w-6 h-6" />
              </div>
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
            <p className="mt-2 text-sm text-[var(--muted-foreground)] leading-relaxed">
              Frosted hit an unexpected hiccup. You can recover below without restarting.
            </p>
            {this.state.error?.message && (
              <pre className="mt-4 max-h-28 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--secondary)]/60 p-3 text-xs font-mono text-left text-rose-600 dark:text-rose-300 whitespace-pre-wrap">
                {this.state.error.message}
              </pre>
            )}
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => this.setState({ hasError: false, error: undefined })}
                className="rounded-lg h-9 px-4"
              >
                Try again
              </Button>
              <Button
                type="button"
                onClick={this.handleReload}
                className="rounded-lg h-9 px-4 gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Reload
              </Button>
            </div>
          </MovingBorderFrame>
        </main>
      );
    }
    return this.props.children;
  }
}
