import {
  createGlobalErrorReporter,
  stripQuery,
  type GlobalErrorReporter,
  type GlobalErrorReporterOptions,
} from './global-errors';

/**
 * Window-level error capture for every browser surface (portals via
 * mountPortal, mWeb, websites): uncaught `error`s and `unhandledrejection`s
 * become one `error` log row each through the flood-guarded reporter.
 *
 * It only listens. It never calls `preventDefault`, never writes to the
 * console and never rethrows, so the browser still prints the error as before.
 */

/** The slice of `window` the capture touches — a real window, or a test double. */
export interface CaptureWindow {
  addEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
  location: { pathname: string; origin: string; href: string };
}

export interface BrowserErrorCaptureOptions extends GlobalErrorReporterOptions {
  /** Defaults to the global `window`; without one (SSR) nothing is installed. */
  window?: CaptureWindow;
}

/** Errors thrown inside a browser extension are not ours to fix. */
const EXTENSION_URL = /(?:chrome|moz|safari(?:-web)?|ms-browser)-extension:\/\//;

/** The first stack frame that names a URL, where the error was really thrown. */
function topFrame(stack: string | undefined): string {
  return stack?.split('\n').find((line) => line.includes('://')) ?? '';
}

function fromExtension(filename: string | undefined, error: unknown): boolean {
  if (filename && EXTENSION_URL.test(filename)) return true;
  return error instanceof Error && EXTENSION_URL.test(topFrame(error.stack));
}

interface ResourceElement {
  tagName: string;
  src?: string;
}

const isResourceElement = (target: unknown): target is ResourceElement =>
  typeof target === 'object' && target !== null && typeof (target as ResourceElement).tagName === 'string';

const isErrorEvent = (event: Event): event is ErrorEvent => 'message' in event || 'error' in event;

/** The path of a same-origin <script>; null for any other element or origin. */
function sameOriginScriptPath(element: ResourceElement, win: CaptureWindow): string | null {
  if (element.tagName.toUpperCase() !== 'SCRIPT' || !element.src) return null;
  try {
    const url = new URL(element.src, win.location.href);
    return url.origin === win.location.origin ? url.pathname : null;
  } catch {
    return null;
  }
}

function errorListener(win: CaptureWindow, report: GlobalErrorReporter) {
  return (event: Event): void => {
    const page = win.location.pathname;
    const target: unknown = event.target;
    // A failed <img>/<script>/<link> load reaches the window only in the capture
    // phase. Of those, only our own scripts (a lost code-split chunk) matter.
    if (target !== win && isResourceElement(target)) {
      const path = sameOriginScriptPath(target, win);
      if (!path) return;
      report({ kind: 'error', error: new Error(`Script failed to load: ${path}`), fatal: false, page, source: path });
      return;
    }
    if (!isErrorEvent(event)) return;
    if (fromExtension(event.filename, event.error)) return;
    const source = event.filename
      ? `${stripQuery(event.filename)}:${event.lineno}:${event.colno}`
      : undefined;
    report({ kind: 'error', error: event.error ?? event.message, fatal: false, page, source });
  };
}

function rejectionListener(win: CaptureWindow, report: GlobalErrorReporter) {
  return (event: Event): void => {
    const { reason } = event as PromiseRejectionEvent;
    if (fromExtension(undefined, reason)) return;
    report({ kind: 'unhandledrejection', error: reason, fatal: false, page: win.location.pathname });
  };
}

let uninstallActive: (() => void) | null = null;

/**
 * Starts the capture once per page; a second call returns the first call's
 * uninstall without adding listeners. The uninstall (for tests and teardown)
 * removes both listeners and allows a fresh install.
 */
export function installBrowserErrorCapture(options: BrowserErrorCaptureOptions): () => void {
  if (uninstallActive) return uninstallActive;
  const win = options.window ?? (globalThis as { window?: CaptureWindow }).window;
  if (!win) return () => undefined;
  const report = createGlobalErrorReporter(options);
  const onError = errorListener(win, report);
  const onRejection = rejectionListener(win, report);
  win.addEventListener('error', onError, true);
  win.addEventListener('unhandledrejection', onRejection);
  const uninstall = () => {
    win.removeEventListener('error', onError, true);
    win.removeEventListener('unhandledrejection', onRejection);
    if (uninstallActive === uninstall) uninstallActive = null;
  };
  uninstallActive = uninstall;
  return uninstall;
}
