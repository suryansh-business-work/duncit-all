import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { OnboardingSlotLockModel } from './onboardingIntegration.model';

/**
 * Serialises bookings of ONE slot instant across every channel and server
 * instance. The meeting service checks that a slot is free and then creates
 * the row; two requests doing that at the same moment (the website and the
 * WhatsApp bot, or two API calls) could both pass the check. Holding this
 * claim around the check-and-create closes that gap: the second request is
 * told the slot is being booked and to pick another.
 *
 * The claim expires on its own (Mongo TTL) if a process dies holding it.
 */

const HOLD_MS = 30_000;

const isDuplicate = (error: unknown) => (error as { code?: number })?.code === 11000;

export async function withSlotLock<T>(requestedAt: string, work: () => Promise<T>): Promise<T> {
  const slot = Date.parse(requestedAt);
  // An unparseable instant is refused by the checks inside `work`, with their own message.
  if (Number.isNaN(slot)) return work();
  // A claim left by a crashed process is cleared here, not after Mongo's next TTL pass (up to a minute late).
  await OnboardingSlotLockModel.deleteOne({ slot_ms: slot, expires_at: { $lt: new Date() } });
  try {
    await OnboardingSlotLockModel.create({ slot_ms: slot, expires_at: new Date(Date.now() + HOLD_MS) });
  } catch (error) {
    if (isDuplicate(error)) {
      throw new GraphQLError('That slot is being booked by someone else right now — please pick another one', { extensions: { code: 'CONFLICT' } });
    }
    throw error;
  }
  try {
    return await work();
  } finally {
    await OnboardingSlotLockModel.deleteOne({ slot_ms: slot }).catch((error: unknown) => logs.server.warn('onboarding', 'slotUnlock', { error, slot }));
  }
}
