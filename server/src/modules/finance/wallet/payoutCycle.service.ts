import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { userAuditService } from '@modules/access/userAudit/userAudit.service';
import type { IFinanceSettings, WithdrawerRole } from '@modules/finance/finance/finance.model';

/**
 * A person's own payout cycle: when the withdrawals they request fall due.
 *
 * Finance sets Duncit's default per role (Finance › Payout Cycles); a person may
 * pick their own, and Finance may change it for them (Finance › User Payout
 * Cycles). The choice only dates a request (`scheduled_for`): no money moves
 * without the person asking and Finance approving. Every change, by either
 * side, lands in the person's change log with who made it.
 */

export const PAYOUT_CYCLE_MODES = ['IMMEDIATE', 'WEEKLY', 'MONTH_END'] as const;
export type PayoutCycleMode = (typeof PAYOUT_CYCLE_MODES)[number];

/** Longest reason Finance may give for changing someone's cycle. */
export const PAYOUT_CYCLE_REASON_MAX = 300;

const isMode = (value: unknown): value is PayoutCycleMode =>
  typeof value === 'string' && (PAYOUT_CYCLE_MODES as readonly string[]).includes(value);

/** Duncit's cycle for a role: venue owners follow the venue cycle, everyone else the host one. Pure. */
export function defaultPayoutMode(
  settings: Pick<IFinanceSettings, 'venue_payout_mode' | 'host_payout_mode'>,
  role: WithdrawerRole
): PayoutCycleMode {
  const mode = role === 'VENUE_OWNER' ? settings.venue_payout_mode : settings.host_payout_mode;
  return isMode(mode) ? mode : 'IMMEDIATE';
}

/** The person's own choice, or null when they follow Duncit's default. Pure. */
export function payoutChoiceOf(user: { finance?: { payout_mode?: unknown } | null } | null | undefined): PayoutCycleMode | null {
  const mode = user?.finance?.payout_mode;
  return isMode(mode) ? mode : null;
}

const badInput = (message: string, field: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

/** A requested cycle: null follows Duncit's default. Pure. */
export function parsePayoutMode(mode: unknown): PayoutCycleMode | null {
  if (mode === null || mode === undefined) return null;
  if (!isMode(mode)) throw badInput('Choose Instant, Weekly or Month end.', 'mode');
  return mode;
}

/** Finance's reason for changing someone else's cycle: required, trimmed, bounded. Pure. */
export function parseCycleReason(reason: unknown): string {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (!text) throw badInput('Say why the payout cycle is being changed.', 'reason');
  if (text.length > PAYOUT_CYCLE_REASON_MAX) {
    throw badInput(`Keep the reason under ${PAYOUT_CYCLE_REASON_MAX} characters.`, 'reason');
  }
  return text;
}

/**
 * Save a person's cycle and record it in their change log; the actor comes from
 * the request in flight. `reason` is '' when the person changes their own.
 */
export async function writePayoutCycle(userId: string, mode: unknown, reason = ''): Promise<PayoutCycleMode | null> {
  const choice = parsePayoutMode(mode);
  const before = Types.ObjectId.isValid(userId)
    ? await UserModel.findByIdAndUpdate(userId, { $set: { 'finance.payout_mode': choice, 'finance.payout_mode_reason': reason } })
    : null;
  if (!before) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
  await userAuditService.record({ userId, before, after: await UserModel.findById(userId).lean() });
  return choice;
}
