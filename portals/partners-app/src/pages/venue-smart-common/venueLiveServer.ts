import { socketOrigin } from '@duncit/shell';
import type { VenueLiveServer } from '@duncit/venue-smart/cameras';
import { appConfig } from '../../config/app-config';
import { urlConfigs } from '../../config/url-configs';

/** Where the live camera picture comes from: the console's own server, with the owner's sign-in. */
export const venueLiveServer: VenueLiveServer = {
  origin: socketOrigin(urlConfigs.graphqlUrl),
  token: () => localStorage.getItem(appConfig.tokenKey),
};
