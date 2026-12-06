import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserVerificationModel, type UserVerificationDoc, type VerificationType } from './verification.model';

export const underReview = () =>
  new GraphQLError('This is already under review. You can submit again once it has been approved or rejected.', {
    extensions: { code: 'VERIFICATION_UNDER_REVIEW' },
  });

export const alreadyVerified = () =>
  new GraphQLError('This is already verified.', { extensions: { code: 'VERIFICATION_ALREADY_APPROVED' } });

/** Mongo's duplicate-key error, which the unique (user_id, type) index raises. */
const isDuplicateKey = (err: unknown) => (err as { code?: number } | null)?.code === 11000;

/**
 * Take the row for this submission, unless one is already being reviewed.
 *
 * A verification under review must not be replaceable: an admin looking at a
 * document while the person swaps it underneath them approves something nobody
 * saw. The consoles hide the form, but the block belongs here — mWeb, the app,
 * the partner console and the API are four doors onto the same row, and a rule
 * enforced in the UI is a rule enforced in none of them.
 *
 * `lockApproved` also refuses a row that is already APPROVED. The KYC types set
 * it: an approved PAN or bank account is something money decisions rest on, so
 * replacing it would quietly undo a review.
 *
 * The filter carries the condition rather than a read-then-write, because two
 * submissions a moment apart would both pass a separate read. When it matches
 * nothing there are two possibilities and the insert tells them apart: no row
 * yet, which succeeds, or a row the filter skipped, whose unique index refuses
 * the insert.
 */
export async function claimForSubmit(
  userId: string,
  type: VerificationType,
  set: Record<string, unknown>,
  options: { lockApproved?: boolean } = {}
): Promise<UserVerificationDoc> {
  const user_id = new Types.ObjectId(userId);
  const blocked = options.lockApproved ? ['PENDING', 'APPROVED'] : ['PENDING'];
  const updated = await UserVerificationModel.findOneAndUpdate(
    { user_id, type, status: { $nin: blocked } },
    { $set: set },
    { new: true }
  );
  if (updated) return updated;
  try {
    return await UserVerificationModel.create({ user_id, type, ...set });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    const existing = await UserVerificationModel.findOne({ user_id, type }).select('status').lean();
    throw existing?.status === 'APPROVED' ? alreadyVerified() : underReview();
  }
}
