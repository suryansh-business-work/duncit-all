import type { VenueLiveServer } from '@duncit/venue-smart/cameras';
import { getSocketUrl } from '../../lib/socket-url';

/** Where the live camera picture comes from: the socket server every mWeb socket uses, with the owner's sign-in. */
export const venueLiveServer: VenueLiveServer = {
  origin: getSocketUrl(),
  token: () => localStorage.getItem('token'),
};
