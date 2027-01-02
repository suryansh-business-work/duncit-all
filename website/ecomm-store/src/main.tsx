import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import type { NormalizedCacheObject } from '@apollo/client';
import './theme/fonts.css';
import { configureLogs, httpTransport, installBrowserErrorCapture } from '@duncit/logs';
import { GLOBAL_ERROR_COMPONENT, redactSensitive } from '@duncit/utils';
import { consentBannerCopy, mountConsentBanner } from '@duncit/brand/consent-banner';
import { siteT } from '@duncit/brand/site-i18n';

import { App } from './app/App';
import { createStoreClient } from './app/apolloClient';
import { preloadPage, storeRoutes } from './app/router';
import { SSR_STATE_GLOBAL, type StoreSsrState } from './app/ssr-contract';
import { bootProductDomains, type ProductDomainsWindow } from './app/product-domains-boot';
import { beginHydration } from './lib/hydration';
import { storeLog } from './lib/log';
import { StoreErrorBoundary } from './components/StoreErrorBoundary';
import { GRAPHQL_URL, mainSiteUrl } from './config/env';
import { captureInstallPrompt, registerServiceWorker } from './lib/pwa';
import { ANALYTICS_TAGS_GLOBAL, startStoreAnalytics, type StoreAnalyticsTags } from './lib/analyticsTags';

declare global {
  interface Window extends ProductDomainsWindow {
    [SSR_STATE_GLOBAL]?: StoreSsrState;
    [ANALYTICS_TAGS_GLOBAL]?: StoreAnalyticsTags;
  }
}

// The Duncit addresses the server rendered with, before anything draws a link.
bootProductDomains(globalThis.window, GRAPHQL_URL);

configureLogs(httpTransport(GRAPHQL_URL.replace(/\/graphql$/, '/logs')), { platform: 'web', portal: 'ecomm' });
// Errors no boundary caught: one scrubbed, flood-guarded row each.
installBrowserErrorCapture({ logger: storeLog, component: GLOBAL_ERROR_COMPONENT, redact: redactSensitive });

// The store's Google Analytics tag and Meta Pixel (Ecomm portal > Settings > Analytics).
startStoreAnalytics(globalThis.window[ANALYTICS_TAGS_GLOBAL], GRAPHQL_URL);

// The tracking-consent banner. The tags above wait for its answer.
mountConsentBanner(consentBannerCopy(siteT), { policyUrl: `${mainSiteUrl()}/policies` });

// Installable, and the shell opens offline (production builds only).
captureInstallPrompt();
registerServiceWorker();

const root = document.getElementById('root');
if (root) {
  // A server-rendered page carries its Apollo cache; the first render draws from it.
  const ssr = globalThis.window[SSR_STATE_GLOBAL];
  const client = createStoreClient({ initialState: ssr?.apollo as NormalizedCacheObject | undefined });
  const app = (
    <StrictMode>
      <StoreErrorBoundary scope="root">
        <App client={client}>
          <RouterProvider router={createBrowserRouter(storeRoutes)} />
        </App>
      </StoreErrorBoundary>
    </StrictMode>
  );
  if (ssr && root.hasChildNodes()) {
    // The page's code first, so the whole server HTML hydrates in one pass.
    // A chunk that fails to load still hydrates; React fetches it on render.
    const hydrate = () => {
      beginHydration();
      hydrateRoot(root, app, {
        // React recovers by drawing the part again in the browser; log where, so a
        // drift between the server's page and the browser's is seen and fixed.
        onRecoverableError: (error, info) => storeLog.warn('ssr', 'hydration', { error, component_stack: info.componentStack ?? '' }),
      });
    };
    preloadPage(globalThis.location.pathname).then(hydrate, hydrate);
  } else {
    createRoot(root).render(app);
  }
}
