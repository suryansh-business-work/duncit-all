// No web font is bundled: the console theme renders in the platform UI face
// (`tokens.font.family`), so nothing is downloaded before first paint. An
// admin-picked family (Branding → Portals) still layers over it at runtime —
// see PortalBranding.
import React, { type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { ApolloProvider } from '@apollo/client/react';
import { BrowserRouter } from 'react-router';
import { AppLocaleProvider, DuncitLocalizationProvider } from '@duncit/app-settings';
import { ConfirmProvider, NotifyHost } from '@duncit/dialogs';
import { SHELL_FALLBACK_FLAT } from './i18n/fallback';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { io } from 'socket.io-client';
import {
  UserProvider,
  PortalModeGate,
  configureSessionSocket,
  type PortalModeGateProps,
} from '@duncit/user-context';
import { useTranslation } from './i18n/useTranslation';
import { DuncitThemeProvider } from '@duncit/theme';
import { configureLogs, createLogger, httpTransport, toPortalKey } from '@duncit/logs';
import { DuncitErrorBoundary } from '@duncit/ui';
import { getOrCreateDuid } from '@duncit/user-core';
import { startWebShortLinkAttribution } from '@duncit/utils';
import { AiLimitHost } from './ai-limits/AiLimitHost';
import { PortalBranding } from './PortalBranding';
import { GlobalProgress } from './chrome/GlobalProgress';
import { loadGoogleClientId } from './lib/google-client-id';
import { ShellRuntimeProvider } from './lib/runtime';
import { socketOrigin } from './lib/socket-origin';
import { PortalSecurityGate } from './security-verification/PortalSecurityGate';
import type { MountPortalOptions } from './types';

const identity = (node: ReactNode): ReactNode => node;

/**
 * The portal-mode gate with the console's live translator attached.
 *
 * @duncit/user-context sits BELOW @duncit/app-settings in the dependency graph
 * (the locale provider reads the signed-in user from it), so the gate takes `t`
 * as a prop rather than calling the hook itself. This is the one component that
 * can hand it one: it renders inside the provider stack below.
 */
export function LocalizedPortalModeGate(props: Readonly<Omit<PortalModeGateProps, 't'>>) {
  const { t } = useTranslation();
  return <PortalModeGate {...props} t={t} />;
}

/**
 * Boot a Duncit console with the shared Shell. Owns the entire common provider
 * stack — Apollo, user/session, theme + color mode, MUI localization, Google
 * OAuth, the router, portal-mode gating and console-log shipping — so each
 * portal only supplies its route tree and a few config values. The chrome
 * (header + sidebar + breadcrumbs) is the Shell's `AppShell`, which the
 * portal's `<App />` wraps its authed routes in.
 *
 * The Google OAuth client id is fetched from the server (which sources it from
 * the Tech portal's env store) before the first render, exactly as mWeb and the
 * native app do — no portal bakes it in at build time.
 */
export function mountPortal(opts: MountPortalOptions): void {
  const {
    config,
    apolloClient,
    graphqlUrl,
    googleClientId = '',
    loadUser,
    userStorageKey,
    children,
    themeExtend,
    wrap = identity,
    extras,
    i18nFallback,
    rootId = 'root',
  } = opts;

  // The portal's own copy layers OVER the shell chrome's, so a portal can
  // override a shared string without forking the shell bundle (rule 38).
  const fallback = { ...SHELL_FALLBACK_FLAT, ...i18nFallback };

  // Ship structured, file-level logs to SignOz (via the server /logs ingest).
  // environment + url + host are auto-detected from the browser at each call.
  // `portal` stamps the portal identity on every log — including shared/generic
  // loggers — so the telemetry Bugs view and SigNoz dashboards slice by portal.
  // toPortalKey: the PORTALS name, so `partners` and `partners-app` never split.
  //
  // The session token and device id ride along as headers, exactly as on a
  // GraphQL call, so the server can attribute the log to the operator who was
  // signed in. Identity is read from the verified token, never from the body.
  configureLogs(
    httpTransport(graphqlUrl.replace(/\/graphql$/, '/logs'), {
      getToken: () => localStorage.getItem(config.tokenKey),
      getDeviceId: getOrCreateDuid,
    }),
    { platform: 'web', portal: toPortalKey(config.key) },
  );

  // Short-link attribution: every portal is a *.duncit.com destination a
  // marketing link may point at, so the landing is reported at boot — before
  // render, because an auth guard immediately rewrites the URL and takes the
  // markers with it. Rejection-free by contract (every failure path inside
  // resolves), so no .catch — which would only add an uncoverable dead branch.
  // The starter applies the shared `.duncit.com` consent cookie (answered on
  // the website or mWeb) and installs the link decorator.
  startWebShortLinkAttribution(graphqlUrl.replace(/\/graphql$/, ''));

  const isAuthed = () => !!localStorage.getItem(config.tokenKey);

  // Real-time session: a profile change made on the phone or in another console
  // lands in this tab's header without a refetch. Configured here rather than
  // per portal — all 17 mount through this function, and 17 copies of the same
  // four lines is 17 chances for one to be forgotten.
  configureSessionSocket(() => {
    const token = localStorage.getItem(config.tokenKey);
    const origin = socketOrigin(graphqlUrl);
    if (!token || !origin) return null;
    return io(origin, { path: '/socket.io', auth: { token }, transports: ['websocket', 'polling'] });
  });

  const routed = (
    <>
      <LocalizedPortalModeGate portalKey={config.key} graphqlUrl={graphqlUrl} appName={config.name}>
        {/* Security Verification: a console sign-in that has not completed it sees
            the screen at whatever address it asked for. One mount, every console. */}
        <PortalSecurityGate portalName={config.fullName ?? config.name}>{children}</PortalSecurityGate>
      </LocalizedPortalModeGate>
      <PortalBranding />
      {/* Above the gate, not inside it: the login screen and the boot sequence
          make requests of their own, and those are exactly the waits a first-time
          visitor has no other signal for. */}
      <GlobalProgress />
      {/* The one snackbar host for every console. `notify()` dispatches a window
          event, so WITHOUT a host mounted the call does not throw — it silently
          drops the message. Six portals mounted one and eleven did not, which
          meant every `notifyError` a shared page raised (the whole failure path
          of the pods, clubs and venues consoles) vanished on those eleven. */}
      <NotifyHost />
      {/* "AI usage limit reached", for every AI screen of every console. */}
      <AiLimitHost />
      {extras}
    </>
  );

  const mountNode = document.getElementById(rootId);
  if (!mountNode) throw new Error(`mountPortal: #${rootId} mount node not found`);

  const render = (clientId: string) => {
    // `useConfirm()` THROWS without a provider above it, and the caller is
    // almost always a SHARED package rather than the portal's own code — so the
    // gap is invisible from inside the console until a route that uses it is
    // opened. @duncit/entity-consoles alone calls it from five places (the pods
    // list delete, auto-pods, pod plans, pod coupons and the clubs list), which
    // is every pod/club/venue console. Mounted here, above the portal's own
    // `wrap`, so all 17 get it and no new console can regress (rule 34).
    const router = (
      <BrowserRouter>
        <ConfirmProvider>{wrap(routed)}</ConfirmProvider>
      </BrowserRouter>
    );
    // With no client id configured in the Tech portal there is nothing to sign
    // in with, so the provider is left out entirely — the sign-in button reads
    // the same empty value and renders its "not configured" state.
    const withGoogle = clientId ? <GoogleOAuthProvider clientId={clientId}>{router}</GoogleOAuthProvider> : router;

    // The page boundary (createAuthed) keeps the chrome up when a page throws;
    // this one is for everything above it — a provider, the gate, the login
    // screen — so nothing in a console can end on a white screen.
    ReactDOM.createRoot(mountNode).render(
      <React.StrictMode>
        <DuncitErrorBoundary logger={createLogger('portal', toPortalKey(config.key))} surface={config.key} scope="root">
        <ApolloProvider client={apolloClient}>
          <ShellRuntimeProvider graphqlUrl={graphqlUrl} tokenKey={config.tokenKey}>
            <UserProvider isAuthed={isAuthed} loadUser={loadUser} storageKey={userStorageKey ?? `${config.key}_user`}>
              <DuncitThemeProvider accent={config.accent} colorThemes={config.colorThemes} storageKey={config.colorModeKey} extend={themeExtend}>
                <AppLocaleProvider fallback={fallback}>
                  {/* `timeZoneAware`, as mWeb and native already mount it: without
                      it every portal renders dates in the VIEWER'S BROWSER zone
                      while the server, mWeb and the app all render them in the
                      admin's configured `time_zone` — so a pod read off Admin
                      disagreed with the WhatsApp message and the email the
                      server sent about the same pod (rule 11). */}
                  <DuncitLocalizationProvider timeZoneAware>{withGoogle}</DuncitLocalizationProvider>
                </AppLocaleProvider>
              </DuncitThemeProvider>
            </UserProvider>
          </ShellRuntimeProvider>
        </ApolloProvider>
        </DuncitErrorBoundary>
      </React.StrictMode>,
    );
  };

  // Resolve the runtime client id first (capped at 3s inside the loader), then
  // render once. `googleClientId` is only the fallback for when the server has
  // none; if resolution itself blows up, render with that fallback.
  loadGoogleClientId(apolloClient, googleClientId)
    .then(render)
    .catch(() => render(googleClientId));
}
