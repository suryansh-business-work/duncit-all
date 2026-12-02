import {
  createGlobalErrorReporter,
  type GlobalErrorReporter,
  type GlobalErrorReporterOptions,
} from './global-errors';

/**
 * React Native's twin of installBrowserErrorCapture, shared by the member app
 * and the CRM app. Framework-free on purpose: it reads `ErrorUtils` and
 * `HermesInternal` off the global object, so nothing here imports react-native.
 *
 * - Every error the global handler sees, fatal or not, becomes one `error` row
 *   (`data.fatal` = isFatal), written BEFORE the previous handler runs, then the
 *   previous handler is always called — React Native's crash path is untouched.
 * - Unhandled promise rejections are tracked through Hermes'
 *   `enablePromiseRejectionTracker` (Hermes is the only engine on RN 0.86).
 *   In a dev build React Native registers its own tracker, which feeds LogBox;
 *   replacing it would hide those warnings, so dev builds keep it.
 */

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

export interface ErrorUtilsLike {
  getGlobalHandler(): GlobalHandler;
  setGlobalHandler(handler: GlobalHandler): void;
}

export interface RejectionTrackerOptions {
  allRejections: boolean;
  onUnhandled: (id: number, rejection: unknown) => void;
  onHandled: (id: number) => void;
}

export interface HermesLike {
  enablePromiseRejectionTracker?: (options: RejectionTrackerOptions) => void;
}

/** The slice of a React Navigation container ref the capture reads the route from. */
export interface NavigationLike {
  isReady(): boolean;
  getCurrentRoute(): { name: string } | undefined;
}

export interface NativeErrorCaptureOptions extends GlobalErrorReporterOptions {
  /** The app's navigation container ref; the row's page is the route on top, or 'app' before it mounts. */
  navigation?: NavigationLike;
  /** Pass `__DEV__`: a dev build keeps React Native's own LogBox rejection tracker. */
  isDev?: boolean;
  /** Default to the globals React Native installs; injectable for tests. */
  errorUtils?: ErrorUtilsLike;
  hermes?: HermesLike;
}

interface NativeGlobals {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesLike;
}

function trackRejections(
  hermes: HermesLike | undefined,
  report: GlobalErrorReporter,
  page: () => string,
  isActive: () => boolean,
): void {
  hermes?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id, rejection) => {
      if (isActive()) report({ kind: 'unhandledrejection', error: rejection, fatal: false, page: page() });
    },
    onHandled: () => undefined,
  });
}

function hookGlobalHandler(
  errorUtils: ErrorUtilsLike,
  report: GlobalErrorReporter,
  page: () => string,
  isActive: () => boolean,
): () => void {
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    // Logged first: a fatal error ends the process inside the previous handler.
    if (isActive()) report({ kind: 'error', error, fatal: isFatal === true, page: page() });
    previous(error, isFatal);
  });
  return () => errorUtils.setGlobalHandler(previous);
}

let uninstallActive: (() => void) | null = null;

/**
 * Starts the capture once per launch; a second call returns the first call's
 * uninstall. The uninstall puts the previous global handler back and stops
 * reporting rejections (Hermes has no way to remove a tracker).
 */
export function installNativeErrorCapture(options: NativeErrorCaptureOptions): () => void {
  if (uninstallActive) return uninstallActive;
  const globals = globalThis as NativeGlobals;
  const errorUtils = options.errorUtils ?? globals.ErrorUtils;
  const report = createGlobalErrorReporter(options);
  const { navigation } = options;
  const page = () => (navigation?.isReady() && navigation.getCurrentRoute()?.name) || 'app';
  let active = true;

  const isActive = () => active;
  const restoreHandler = errorUtils ? hookGlobalHandler(errorUtils, report, page, isActive) : () => undefined;
  if (!options.isDev) {
    trackRejections(options.hermes ?? globals.HermesInternal, report, page, isActive);
  }

  const uninstall = () => {
    active = false;
    restoreHandler();
    if (uninstallActive === uninstall) uninstallActive = null;
  };
  uninstallActive = uninstall;
  return uninstall;
}
