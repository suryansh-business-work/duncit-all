import { anyVenueCameraOn, liveDeskOn, VENUE_SMART_FLAGS } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { CameraPart } from './CameraPart';
import { DeskHeader } from './DeskHeader';
import { GuestsCard } from './GuestsCard';
import { OrdersCard } from './OrdersCard';
import { SalesTodayPart } from './SalesTodayPart';
import { TablesCard } from './TablesCard';

/**
 * Venue Smart: Live Desk — the picked venue right now on one screen: guests
 * inside, the live camera, tables, waiting orders and today's sales, read again
 * on their own while the screen is open. A part whose feature is off is not
 * drawn and asks the server for nothing.
 */
export function LiveDeskScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartPage
      title={t('mweb.studioOptions.smartLiveDesk')}
      testID="venue-smart-live-desk-screen"
      on={liveDeskOn(isOn)}
    >
      {(venueId) => (
        <>
          <DeskHeader />
          {isOn(VENUE_SMART_FLAGS.FOOTFALL) ? <GuestsCard key={venueId} venueId={venueId} /> : null}
          {anyVenueCameraOn(isOn) ? <CameraPart key={venueId} venueId={venueId} /> : null}
          {isOn(VENUE_SMART_FLAGS.TABLES) ? (
            <TablesCard key={venueId} venueId={venueId} withQr={isOn(VENUE_SMART_FLAGS.TABLE_QR)} />
          ) : null}
          {isOn(VENUE_SMART_FLAGS.KITCHEN_ORDERS) ? (
            <OrdersCard key={venueId} venueId={venueId} />
          ) : null}
          {isOn(VENUE_SMART_FLAGS.REPORTS) ? (
            <SalesTodayPart key={venueId} venueId={venueId} />
          ) : null}
        </>
      )}
    </VenueSmartPage>
  );
}
