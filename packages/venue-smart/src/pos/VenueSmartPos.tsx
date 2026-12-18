import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import PosCounter from './PosCounter';
import type { ToolTabControl } from './shared/useToolTab';

export interface VenueSmartPosProps extends VenueSmartHostProps {
  /** The venue the host's picker chose (one that serves food). */
  venueId: string;
  /** Opens POS settings, where the owner adds a register. */
  onOpenSettings: () => void;
  /** The bills list's tab (OPEN, HELD, PAID, VOID) held in the host's URL; without it the tool keeps its own. */
  billsTab?: ToolTabControl;
  /** The bill to open on the desk (a table's View order), from the host's URL (`venueSmartBillOf`). */
  openBillId?: string | null;
}

/**
 * Counter POS: the owner rings up a bill at the venue's till from the web.
 * Menu, bill, then payment: cash with change, a UPI QR on the venue's own
 * Razorpay (paid only when the server says so), or a card recorded from the
 * venue's own machine. Hold, resume, move, merge, void, discounts, KOTs,
 * shifts and refunds. The same server operations, rules and words as the
 * Venue Studio app's POS tab, behind the same POS flag.
 */
export default function VenueSmartPos({ venueId, logger, onNavigate, onOpenSettings, billsTab, openBillId }: Readonly<VenueSmartPosProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.POS)} testId="venue-smart-pos">
        {() => <PosCounter venueId={venueId} onOpenSettings={onOpenSettings} billsTab={billsTab} openBillId={openBillId} />}
      </SmartGate>
    </SmartHost>
  );
}
