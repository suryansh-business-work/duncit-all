import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import type { ToolTabControl } from '../pos/shared/useToolTab';
import ReputationBoard from './ReputationBoard';
import type { GoogleReturn } from './useGoogleReturn';

export interface VenueSmartReputationProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
  /** The section (overview, reviews, approvals, feedback, links, settings) held in the host's URL; without it the tool keeps its own. */
  sectionTab?: ToolTabControl;
  /** What Google's sign-in said on its way back to the page (`?google=`, `?error=`); the host clears it once seen. */
  googleReturn?: GoogleReturn;
}

/**
 * Reviews & ratings (AI Reputation Management): Duncit feedback and its
 * complaints, the venue's Google reviews with replies the owner approves,
 * review QR codes and the settings. Duncit's rating and Google's are always
 * shown apart. The Venue Studio app's screen on the web, behind the same
 * REPUTATION flag; its AI buttons also need REPUTATION_AI and the venue's own
 * AI switch.
 */
export default function VenueSmartReputation({ venueId, logger, onNavigate, sectionTab, googleReturn }: Readonly<VenueSmartReputationProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.REPUTATION)} testId="venue-smart-reputation">
        {(isOn) => <ReputationBoard venueId={venueId} aiFlag={isOn(VENUE_SMART_FLAGS.REPUTATION_AI)} tab={sectionTab} googleReturn={googleReturn} />}
      </SmartGate>
    </SmartHost>
  );
}
