import { createPortalRuntime } from '@duncit/shell';
import { studioConnectConfig } from './config/studio-connect-config';
import { graphqlUrl } from './runtime';

/** The partner consent page's own Apollo client, session and sign-in (config/studio-connect-config.ts). */
export const studioRuntime = createPortalRuntime(studioConnectConfig, graphqlUrl);
