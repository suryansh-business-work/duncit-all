import { mountPortal } from '@duncit/shell';
import { flattenCatalogue, UPLOADS_CONSOLE_CATALOGUE } from '@duncit/app-settings';
import { createSessionUserLoader } from '@duncit/user-context';
import { appConfig } from './config/app-config';
import { uploadsLog } from './lib/logger';
import { graphqlUrl, runtime } from './runtime';
import App from './App';

/**
 * The Uploads console, on uploads.duncit.com: every file uploaded anywhere on
 * Duncit (ImageKit or the VPS store), who uploaded it, from where, its AI audit
 * and its history — plus the upload settings and the media organizer that
 * moved here from Admin and Tech. Its copy is the `uploads` namespace, plus
 * the branches those moved screens keep (UPLOADS_CONSOLE_CATALOGUE).
 */
mountPortal({
  config: appConfig,
  apolloClient: runtime.apolloClient,
  graphqlUrl,
  logsPortal: uploadsLog,
  i18nFallback: flattenCatalogue(UPLOADS_CONSOLE_CATALOGUE),
  loadUser: createSessionUserLoader(runtime.apolloClient),
  children: <App />,
});
