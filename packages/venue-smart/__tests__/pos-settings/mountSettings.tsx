/**
 * The POS settings tool as a host mounts it, with every read answered by its
 * operation name and every sent operation recorded.
 */
import { vi } from 'vitest';
import type { VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartPosSettings } from '../../src/pos-settings';
import type { ToolTabControl } from '../../src/pos';
import { ALL_POS_FLAGS, menu, mountSmart, q, register, staff, shift, VENUE_ID } from '../pos/posFixtures';
import { testLogger } from '../pos/render';
import type { ScriptedAnswer, SentOperation } from '../pos/scriptedLink';

/** The reads every tab may ask for, answered with one of each. */
export const settingsReads = (): Record<string, ScriptedAnswer> => ({
  WebPosCurrency: q({ venuePosMenu: { venue_id: VENUE_ID, currency_symbol: menu().currency_symbol, tax_mode: 'EXCLUSIVE', gst_pct: 5 } }),
  WebPosStaff: q({ venueStaffMembers: [staff()] }),
  WebPosRegisters: q({ venueRegisters: [register()] }),
  WebPosShifts: q({ venueShifts: [shift()] }),
});

interface Options {
  answers?: Record<string, ScriptedAnswer>;
  flags?: VenueSmartFlagKey[];
  settingsTab?: ToolTabControl;
}

export function mountSettings({ answers = {}, flags = ALL_POS_FLAGS, settingsTab }: Options = {}) {
  const sent: SentOperation[] = [];
  const logger = testLogger();
  const { unmount } = mountSmart(<VenueSmartPosSettings venueId={VENUE_ID} logger={logger} onNavigate={vi.fn()} settingsTab={settingsTab} />, {
    answers: { ...settingsReads(), ...answers },
    flags,
    sent,
  });
  return { sent, logger, unmount };
}
