import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logs } from '@duncit/logs';

interface Props {
  children: ReactNode;
  /** Called when the splash breaks, so the app carries on as if it had left. */
  onFail?: () => void;
}

/**
 * The boot splash's own error boundary. A broken splash must never cover the
 * app with an error panel (the app's ErrorBoundary would): it logs and gets out
 * of the way.
 */
export class SplashBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    logs.mobileApp.warn('SplashOverlay', 'crash', {
      error,
      componentStack: info.componentStack ?? '',
      msg: 'The boot splash failed; the app opened without it',
    });
    this.props.onFail?.();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
