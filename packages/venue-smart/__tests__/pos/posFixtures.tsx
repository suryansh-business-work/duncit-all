/**
 * The mount for the owner's Venue Smart counter, kitchen board and POS
 * settings suites: a tool with every read answered by name, and the counter
 * POS tool as a host mounts it. The server's shapes live in posData.
 */
import type { ReactElement } from 'react';
import type { VenueSmartFlagKey } from '@duncit/utils';
import { vi } from 'vitest';
import { VenueSmartPos, type ToolTabControl } from '../../src/pos';
import { ALL_POS_FLAGS, flagsOn, VENUE_ID } from './posData';
import { renderWithLink, testLogger } from './render';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from './scriptedLink';

export * from './posData';

interface MountOptions {
  answers?: Record<string, ScriptedAnswer>;
  flags?: VenueSmartFlagKey[];
  sent?: SentOperation[];
}

/** A Venue Smart tool with the flags on and every read answered by its operation name. */
export function mountSmart(ui: ReactElement, { answers = {}, flags = ALL_POS_FLAGS, sent = [] }: MountOptions = {}) {
  return renderWithLink(ui, scriptedLink({ ...flagsOn(...flags), ...answers }, sent));
}

/** The variables of every operation sent with this name, in order. */
export const sentAs = (sent: readonly SentOperation[], name: string) => sent.filter((op) => op.name === name).map((op) => op.variables);

interface ToolOptions {
  logger?: ReturnType<typeof testLogger>;
  onOpenSettings?: () => void;
  billsTab?: ToolTabControl;
  openBillId?: string | null;
}

/** The counter POS tool for the venue, as a host mounts it. */
export const posTool = ({ logger = testLogger(), onOpenSettings = vi.fn(), billsTab, openBillId }: ToolOptions = {}) => (
  <VenueSmartPos venueId={VENUE_ID} logger={logger} onNavigate={vi.fn()} onOpenSettings={onOpenSettings} billsTab={billsTab} openBillId={openBillId} />
);
