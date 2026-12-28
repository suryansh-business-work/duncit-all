import { liveDeskOn } from '@duncit/utils';
import { LiveServer, type VenueLiveServer } from '../cameras/live/liveServer';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import LiveDeskBoard from './LiveDeskBoard';

export interface VenueSmartLiveDeskProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
  /** The host's Duncit server, for the live camera picture. */
  live: VenueLiveServer;
}

/**
 * Live Desk: the picked venue right now on one screen — guests inside, visitors,
 * tables in use and their boxes, the live camera, today's sales and the orders
 * waiting — read again on its own. Each part follows its own Venue Smart flag.
 */
export default function VenueSmartLiveDesk({ venueId, live, logger, onNavigate }: Readonly<VenueSmartLiveDeskProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <LiveServer server={live}>
        <SmartGate on={liveDeskOn} testId="venue-smart-live-desk">
          {(isOn) => <LiveDeskBoard venueId={venueId} isOn={isOn} />}
        </SmartGate>
      </LiveServer>
    </SmartHost>
  );
}
