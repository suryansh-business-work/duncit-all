import { Component, type ErrorInfo, type ReactNode } from 'react';
import { logs } from '@duncit/logs';
import { BOUNDARY_LOG_COMPONENT, buildCrashReport, crashLogData, crashLogError, type CrashReport } from '@duncit/utils';
import { fill, type BookingCopy } from '@duncit/earn-meeting';
import { GHOST_BUTTON, PRIMARY_BUTTON } from './ui';

interface Props {
  copy: BookingCopy;
  /** Where a visitor can describe what happened (the main site's contact page). */
  contactUrl: string;
  children: ReactNode;
}

interface State {
  crashed: boolean;
  report: CrashReport | null;
  reported: boolean;
}

/**
 * The booking's error boundary. A crash shows Retry and Report an issue in
 * place of the form — the rest of the page keeps working — and is logged the
 * way every Duncit boundary logs one (@duncit/utils' crash report: scrubbed
 * of tokens and personal data), so it lands on the Tech portal's Error
 * Boundaries page. A visitor has no account to file feedback under, so
 * Report marks the crash REPORTED and opens the contact page.
 */
export class BookingBoundary extends Component<Props, State> {
  state: State = { crashed: false, report: null, reported: false };

  static getDerivedStateFromError(): Partial<State> {
    return { crashed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const report = buildCrashReport({
      error,
      componentStack: info.componentStack,
      scope: 'page',
      route: globalThis.location.pathname,
      surface: 'earnwith-website',
      platform: 'web',
    });
    logs.website.earnwith.error(report.route, BOUNDARY_LOG_COMPONENT, { error: crashLogError(report), ...crashLogData(report, 'CAUGHT') });
    this.setState({ report });
  }

  private readonly retry = () => this.setState({ crashed: false, report: null, reported: false });

  private readonly report = () => {
    const { report } = this.state;
    if (report && !this.state.reported) {
      logs.website.earnwith.warn(report.route, BOUNDARY_LOG_COMPONENT, { error: crashLogError(report), ...crashLogData(report, 'REPORTED') });
    }
    this.setState({ reported: true });
    globalThis.open(this.props.contactUrl, '_blank', 'noopener');
  };

  render() {
    if (!this.state.crashed) return this.props.children;
    const { copy } = this.props;
    const reference = this.state.report?.crash_id;
    return (
      <div role="alert" className="rounded-card border border-line bg-surface p-6 text-center">
        <p className="font-head text-xl font-extrabold text-ink">{copy.boundaryTitle}</p>
        <p className="mt-2 text-sm text-ink-soft">{copy.boundaryText}</p>
        {reference ? <p className="mt-2 text-xs text-ink-soft">{fill(copy.boundaryReference, { id: reference })}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" className={PRIMARY_BUTTON} onClick={this.retry}>
            {copy.boundaryRetry}
          </button>
          <button type="button" className={GHOST_BUTTON} onClick={this.report}>
            {copy.boundaryReport}
          </button>
        </div>
        {this.state.reported ? (
          <p className="mt-3 text-sm text-ink" role="status">
            {copy.boundaryReported}
          </p>
        ) : null}
      </div>
    );
  }
}
