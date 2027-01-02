// Self-hosted Quicksand (variable weight axis) — replaces the Google Fonts
// <link> in index.html; same font, served from our own origin.
import '@fontsource-variable/quicksand/wght.css';
import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { gql } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { BrowserRouter } from 'react-router';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { io } from 'socket.io-client';
import {
  UserProvider,
  PortalModeGate,
  configureSessionSocket,
  type PortalModeGateProps,
} from '@duncit/user-context';
import { useTranslation } from './i18n/useTranslation';
import { getSocketUrl } from './lib/socket-url';
import { forwardChatNew } from './components/chat-state/chatAlerts';
import { apolloClient } from './apollo';
import { captureShortLinkClick } from './lib/short-link-journey';
import { requireAuthForShortLinkLanding } from './lib/session-guard';
import { loadUserInfo } from './user-info/load';
import { urlConfigs } from './config/url-configs';
import './config/load-product-domains'; // Tech-portal product domains, fetched at boot without blocking
import { configureLogs, httpTransport, logs } from '@duncit/logs';
import './lib/global-error-capture';
import { getOrCreateDuid } from '@duncit/user-core';
import { setPartnerPortalOrigin } from '@duncit/onboarding';
import { ColorModeProvider } from './ColorModeContext';
import { AppLocaleProvider, DuncitLocalizationProvider } from '@duncit/app-settings';
import { MWEB_FALLBACK_FLAT } from './i18n/fallback';
import { StudioModeProvider } from './StudioModeContext';
import ErrorBoundary from './components/ErrorBoundary';
import SessionFailureDialog from './components/SessionFailureDialog';
import App from './App';
import { initPwa } from './pwa';
import { setRuntimeConfig, getGoogleClientId } from './config/runtimeConfig';

// Public client config (Google OAuth client id + Maps key) — fetched from the
// server, which sources it from the Tech portal. The bundled Vite env is only a
// local-dev fallback (see config/runtimeConfig.ts).
const PUBLIC_CLIENT_CONFIG = gql`
  query MwebPublicClientConfig {
    publicClientConfig {
      google_client_id
      google_maps_api_key
      apple_services_id
      apple_web_redirect_uri
      partners_url
    }
  }
`;

initPwa().catch((error) => logs.mWeb.error('main', 'initPwa', { error }));

// Global image fallback: replace any broken/404 <img> with a placeholder
document.addEventListener(
  'error',
  (e) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'IMG') {
      const img = t as HTMLImageElement;
      if (!img.dataset.fallback) {
        img.dataset.fallback = '1';
        img.src = '/img-placeholder.svg';
      }
    }
  },
  true // capture phase — fires before React synthetic events
);

const isAuthed = () => !!localStorage.getItem('token');

// Real-time: a profile change made in a portal or on the phone lands in this
// tab without a refetch. The factory is what keeps `@duncit/user-context` free
// of a socket.io dependency — each surface opens its own connection.
// The same connection carries `chat:new`, a message in a room this tab is not
// showing, which ChatNewAlerts turns into a ping and a toast.
configureSessionSocket(() => {
  const token = localStorage.getItem('token');
  if (!token) return null;
  const socket = io(getSocketUrl(), {
    path: '/socket.io',
    auth: { token },
    // Same fallback as the chat sockets: some networks block WebSockets.
    transports: ['websocket', 'polling'],
  });
  forwardChatNew(socket);
  return socket;
});

// Ship structured, file-level logs to SignOz (via the server /logs ingest).
// environment + url + host are auto-detected from the browser at each call.
//
// The token and device id ride along as headers, exactly as on a GraphQL call:
// the server reads WHO from the verified token, never from the body, so a bug
// arrives with the account behind it instead of just a stack trace.
configureLogs(
  httpTransport(urlConfigs.graphqlUrl.replace(/\/graphql$/, '/logs'), {
    getToken: () => localStorage.getItem('token'),
    getDeviceId: getOrCreateDuid,
  }),
  { platform: 'web', client: () => ({ app_version: __APP_VERSION__ }) },
);

// Read the short-link click id BEFORE anything else runs. RequireAuth rewrites
// the URL to /login?redirect=… for signed-out visitors — by then the parameter
// is gone from location.search.
captureShortLinkClick(globalThis.window.location.search).catch((error) =>
  logs.mWeb.error('main', 'captureShortLinkClick', { error }),
);
// …then send the visitor to sign in, because a short link is measured by the
// account it produces. Runs AFTER the capture so the click id is already on
// its way: this only rewrites the URL, it does not reload.
requireAuthForShortLinkLanding();
// (The capture above also installs the link decorator that re-attaches the
// stored tags to every outbound duncit link — see startWebShortLinkAttribution.)

/**
 * The portal-mode gate with mWeb's live translator attached.
 *
 * @duncit/user-context sits BELOW @duncit/app-settings in the dependency graph
 * (the locale provider reads the signed-in user from it), so the gate takes `t`
 * as a prop rather than calling the hook itself. Hoisted to module scope so it
 * is not redefined on every render (S6478).
 */
function LocalizedPortalModeGate(props: Readonly<Omit<PortalModeGateProps, 't'>>) {
  const { t } = useTranslation();
  return <PortalModeGate {...props} t={t} />;
}

// Public client config (Google client id + Maps key); a failure keeps the build-time values.
const configReady = apolloClient
  .query<any>({ query: PUBLIC_CLIENT_CONFIG, fetchPolicy: 'network-only' })
  .then(({ data }) => {
    const c = data?.publicClientConfig;
    if (c) {
      setRuntimeConfig({
        googleClientId: c.google_client_id,
        googleMapsApiKey: c.google_maps_api_key,
        appleServicesId: c.apple_services_id,
        appleWebRedirectUri: c.apple_web_redirect_uri,
      });
      setPartnerPortalOrigin(c.partners_url);
    }
  })
  .catch(() => undefined);

/**
 * Google sign-in with the client id the public config carries. First paint used
 * to wait on that round trip — the whole mount was held behind it, for up to 3s
 * on a slow network — only so this provider started with the right id. It now
 * starts with the build-time one, and GoogleLogin re-initialises (its effect
 * keys on clientId) the moment the server's lands.
 */
function RuntimeGoogleOAuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [clientId, setClientId] = useState(getGoogleClientId);
  useEffect(() => {
    let live = true;
    configReady.then(() => {
      if (live) setClientId(getGoogleClientId());
    });
    return () => {
      live = false;
    };
  }, []);
  return <GoogleOAuthProvider clientId={clientId}>{children}</GoogleOAuthProvider>;
}

function mount() {
  // A top-level ErrorBoundary wraps the WHOLE provider tree (not just the routes)
  // so a boot-time throw from a provider / gate / failing query shows the
  // recoverable fallback instead of unmounting React to a blank white screen.
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary scope="root">
        <ApolloProvider client={apolloClient}>
          <UserProvider isAuthed={isAuthed} loadUser={loadUserInfo} storageKey="mweb_user" autoMountFailureDialog={false}>
            <AppLocaleProvider fallback={MWEB_FALLBACK_FLAT}>
            <ColorModeProvider>
              <SessionFailureDialog />
              <StudioModeProvider>
                <DuncitLocalizationProvider timeZoneAware>
                  <RuntimeGoogleOAuthProvider>
                    {/* The v7_* opt-ins are gone: react-router 7 IS that behaviour. */}
                    <BrowserRouter>
                      <LocalizedPortalModeGate portalKey="mweb" graphqlUrl={urlConfigs.graphqlUrl} appName="Duncit"><App /></LocalizedPortalModeGate>
                    </BrowserRouter>
                  </RuntimeGoogleOAuthProvider>
                </DuncitLocalizationProvider>
              </StudioModeProvider>
            </ColorModeProvider>
            </AppLocaleProvider>
          </UserProvider>
        </ApolloProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

mount();
