/*
  What `@/venueSmart/live/liveConnection` means inside the studio apps (metro,
  jest and tsconfig point that one specifier here). The member module is
  imported by its real path: through the alias it would load this file again.
*/
import {
  openLiveConnection as openMemberConnection,
  openLiveSocket,
  type LiveConnection,
} from '../../../mobile-app/src/venueSmart/live/liveConnection';
import { currentDeviceSession } from '../venueSmart/device/deviceSession.store';
import { connectVenueLan } from '../venueSmart/live/lanViewer';

/**
 * Venue Studio watches a camera over the venue's own Wi-Fi first, and through
 * Duncit when that does not answer: as the paired device this phone is, else
 * with the owner's sign-in.
 */
export async function openLiveConnection(): Promise<LiveConnection> {
  const deviceSession = currentDeviceSession();
  const opened = deviceSession
    ? { socket: openLiveSocket({ deviceSession }) }
    : await openMemberConnection();
  return { ...opened, connectLan: connectVenueLan };
}
