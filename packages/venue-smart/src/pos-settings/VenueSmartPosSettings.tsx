import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import type { ToolTabControl } from '../pos/shared/useToolTab';
import PosSettings from './PosSettings';

export interface VenueSmartPosSettingsProps extends VenueSmartHostProps {
  /** The venue the host's picker chose (one that serves food). */
  venueId: string;
  /** The settings tab (staff, registers, shifts, today) held in the host's URL; without it the tool keeps its own. */
  settingsTab?: ToolTabControl;
}

/**
 * POS settings: the owner's set-up of the counter from the web. Staff and
 * their PINs, registers, the shift history and, with REPORTS on, today's
 * summary. The same server operations and rules as the Venue Studio app's POS
 * settings screens, behind the same POS flag.
 */
export default function VenueSmartPosSettings({ venueId, logger, onNavigate, settingsTab }: Readonly<VenueSmartPosSettingsProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.POS)} testId="venue-smart-pos-settings">
        {() => <PosSettings venueId={venueId} tab={settingsTab} />}
      </SmartGate>
    </SmartHost>
  );
}
