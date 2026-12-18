import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import type { PeriodDateField } from './forms/custom-period';
import InsightsBoard from './InsightsBoard';

export interface VenueSmartInsightsProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
  /** The host's standard date picker for a custom period's two days (the one its wallet statement uses). */
  DateField: PeriodDateField;
}

/**
 * Reports: sales, paid orders and the average order, visitors in and out by
 * hour with the busiest hour and camera gaps, and how the tables were used,
 * over the Venue Studio app's report periods, with the figures to download.
 * The app's Reports screen on the web, behind the same REPORTS flag.
 */
export default function VenueSmartInsights({ venueId, logger, onNavigate, DateField }: Readonly<VenueSmartInsightsProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.REPORTS)} testId="venue-smart-insights">
        {(isOn) => <InsightsBoard venueId={venueId} isOn={isOn} DateField={DateField} />}
      </SmartGate>
    </SmartHost>
  );
}
