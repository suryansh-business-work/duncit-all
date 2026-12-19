/**
 * The mount for the Venue Smart floor suites (Tables, Devices, Cameras,
 * Reports): the tool behind a link that answers each operation by name, with
 * the flags given on, a logger and a navigation a test can read. The answer
 * helpers (typed from the server SDL), the link and the render are the POS
 * suites' own, shared rather than copied.
 */
import type { ReactElement, ReactNode } from 'react';
import { vi } from 'vitest';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { SmartHost, type VenueSmartPlace } from '../../src/common/host';
import { flagsOn } from '../pos/posFixtures';
import { renderWithLink, testLogger } from '../pos/render';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '../pos/scriptedLink';

export { m, q, sentAs, serverError } from '../pos/posFixtures';
export { STAY_PENDING, type ScriptedResult, type SentOperation } from '../pos/scriptedLink';

export const VENUE = 'venue-1';

/** Every flag the floor tools read. */
export const FLOOR_FLAGS: VenueSmartFlagKey[] = [
  VENUE_SMART_FLAGS.TABLES,
  VENUE_SMART_FLAGS.TABLE_QR,
  VENUE_SMART_FLAGS.STAFF_TASKS,
  VENUE_SMART_FLAGS.DEVICES,
  VENUE_SMART_FLAGS.PHONE_CAMERAS,
  VENUE_SMART_FLAGS.NETWORK_CAMERAS,
  VENUE_SMART_FLAGS.FOOTFALL,
  VENUE_SMART_FLAGS.TABLE_MONITORING,
  VENUE_SMART_FLAGS.REPORTS,
];

/** The host's two hands: a logger and a navigation, both readable. */
export const makeHost = () => ({ logger: testLogger(), onNavigate: vi.fn<(place: VenueSmartPlace) => void>() });

/** The host's Duncit server, for the live picture. */
export const LIVE = { origin: 'https://server.test', token: () => 'owner-token' };

interface MountOptions {
  answers?: Record<string, ScriptedAnswer>;
  flags?: VenueSmartFlagKey[];
  sent?: SentOperation[];
}

/** A floor tool with these flags on and every operation answered by its name. */
export function mountFloor(ui: ReactElement, { answers = {}, flags = FLOOR_FLAGS, sent = [] }: MountOptions = {}) {
  return renderWithLink(ui, scriptedLink({ ...flagsOn(...flags), ...answers }, sent));
}

/** One part of a tool, inside the host it is given (for parts a test drives on their own). */
export function mountPart(ui: ReactNode, host = makeHost(), options: MountOptions = {}) {
  const view = mountFloor(
    <SmartHost logger={host.logger} onNavigate={host.onNavigate}>
      {ui}
    </SmartHost>,
    options,
  );
  return { ...view, host };
}
