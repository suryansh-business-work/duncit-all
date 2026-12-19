import type { LevelFns } from '@duncit/logs';
import { SmartHost } from '../../common/host';
import LiveModeCard from './LiveModeCard';

export interface AdminVenueLiveProps {
  venueId: string;
  logger: LevelFns;
}

/**
 * Staff view of one venue's live camera switch, in the Venues portal: over the
 * venue's Wi-Fi and then through Duncit, only the Wi-Fi, or off. Staff choose
 * how the picture travels; the server never lets them watch.
 */
export default function AdminVenueLive({ venueId, logger }: Readonly<AdminVenueLiveProps>) {
  return (
    <SmartHost logger={logger}>
      <LiveModeCard venueId={venueId} />
    </SmartHost>
  );
}
