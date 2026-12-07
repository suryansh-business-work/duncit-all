import { GraphQLError } from 'graphql';
import { numberHolderFilter } from '@modules/access/user/number-owner';
import { UserModel } from '@modules/access/user/user.model';
import { normalizeEmail, normalizePhone } from '@modules/platform/otp/otp.service';
import { meetingService, REAPPLY_BLOCK_MESSAGES, type ReapplyBlock } from './meeting.service';
import type { SurveyKind } from './survey.model';

/**
 * Whether the email or WhatsApp number a website visitor is typing already
 * belongs to someone who cannot book this kind of call again: a call already
 * booked, an onboarding still being decided, or one that is finished.
 *
 * Asked while the Details step is typed, so the refusal is a correction beside
 * the box that caused it rather than a dead end after the email code. The same
 * check runs again inside `bookEarnMeeting`, because two people can type the
 * same contact at once and the website is only a hint.
 *
 * Public on purpose, like `signupContactAvailability`: there is no account yet.
 * The answer is a code, never a name, a date or a request number.
 */

export interface EarnContactCheck {
  email_block: ReapplyBlock | null;
  phone_block: ReapplyBlock | null;
}

export interface EarnContactCheckInput {
  kind: SurveyKind;
  email?: string | null;
  phone_extension?: string | null;
  phone_number?: string | null;
}

/** The email's history: the account holding it, or the guest rows booked with it. */
async function emailBlock(kind: SurveyKind, email: string): Promise<ReapplyBlock | null> {
  const account = await UserModel.findOne({ 'auth.email': email }).select('_id').lean();
  const who = account ? { userId: String(account._id) } : { guestEmail: email };
  return meetingService.reapplyBlock(await meetingService.latestRow(who, kind), kind);
}

/** The number's history: the account it reaches first, then any guest row booked with it. */
async function phoneBlock(kind: SurveyKind, extension: string, number: string): Promise<ReapplyBlock | null> {
  const account = await UserModel.findOne(numberHolderFilter(extension, number)).select('_id').lean();
  if (account) {
    const block = await meetingService.reapplyBlock(await meetingService.latestRow({ userId: String(account._id) }, kind), kind);
    if (block) return block;
  }
  return meetingService.reapplyBlock(await meetingService.latestGuestRowByPhone(extension, number, kind), kind);
}

export const earnMeetingContact = {
  /** Each half is null when it was not asked about or is free to book with. A malformed value is refused, never reported as free. */
  async check(input: EarnContactCheckInput): Promise<EarnContactCheck> {
    const rawEmail = String(input.email ?? '').trim();
    const rawNumber = String(input.phone_number ?? '').trim();
    const phone = rawNumber ? normalizePhone(input.phone_extension, rawNumber) : null;
    const [email_block, phone_block] = await Promise.all([
      rawEmail ? emailBlock(input.kind, normalizeEmail(rawEmail)) : null,
      phone ? phoneBlock(input.kind, phone.phone_extension, phone.phone_number) : null,
    ]);
    return { email_block, phone_block };
  },

  /**
   * The booking's own copy of the check, run before the email proof is spent.
   * The refusal names the field, so the website sends the visitor back to the
   * box that caused it instead of to the slot picker.
   */
  async assertBookable(input: EarnContactCheckInput): Promise<void> {
    const { email_block, phone_block } = await earnMeetingContact.check(input);
    const block = email_block ?? phone_block;
    if (!block) return;
    throw new GraphQLError(REAPPLY_BLOCK_MESSAGES[block], { extensions: { code: 'CONFLICT', field: email_block ? 'email' : 'phone_number', block } });
  },
};
