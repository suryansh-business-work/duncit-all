import { GraphQLError } from 'graphql';
import { OTP_TTL_MINUTES } from '@modules/platform/otp/otp.constants';
import type { IOtpChallenge } from '@modules/platform/otp/otp.model';
import { anyDelivered, otpService } from '@modules/platform/otp/otp.service';
import { UserModel } from '@modules/access/user/user.model';
import { validate } from '@utils/validate';
import { earnEmailOtpRequestSchema, earnEmailOtpVerifySchema } from './earnMeeting.validator';

/**
 * The website booking's email proof, through the ONE shared `otpService`.
 *
 * Every booking needs it, account or not: it is what lets a stranger's form
 * send meeting details to a mailbox. The captcha gates the send (resolver),
 * the code proves the mailbox, and the grant it earns is spent by the booking.
 */

const PURPOSE = 'EARN_MEETING_EMAIL';

export interface EarnMeetingOtpRequest {
  expires_at: string;
  resend_after_seconds: number;
  expires_in_minutes: number;
  /** Whether a medium really carried the code — the form says "check your inbox" only when it did. */
  sent: boolean;
  /** Echoed back ONLY while no provider is configured; null whenever a real send happened. */
  test_code: string | null;
}

export const earnMeetingOtp = {
  async requestEmail(input: unknown, requestedBy: string | null): Promise<EarnMeetingOtpRequest> {
    const { name, email } = await validate(earnEmailOtpRequestSchema, input);
    const issued = await otpService.request({ purpose: PURPOSE, mediums: ['EMAIL'], email, recipient_name: name, requested_by: requestedBy });
    // A configured mailer that refused is an error the person can act on, never a silent "sent".
    if (!anyDelivered(issued.deliveries) && !issued.test_code) {
      const reason = issued.deliveries.find((d) => d.reason)?.reason ?? 'Please try again.';
      throw new GraphQLError(`We could not send the code to your email address. ${reason}`, { extensions: { code: 'SERVICE_UNAVAILABLE' } });
    }
    return {
      expires_at: issued.expires_at,
      resend_after_seconds: issued.resend_after_seconds,
      expires_in_minutes: OTP_TTL_MINUTES,
      sent: anyDelivered(issued.deliveries),
      test_code: issued.test_code,
    };
  },

  /**
   * Proves the mailbox and hands back the one-shot grant the booking spends —
   * and whether a Duncit account already holds the address, so the form can
   * say the meeting joins it (and skip the "create my account" switch). Only
   * the owner of the mailbox ever learns that: the code is the question.
   */
  async verifyEmail(input: unknown): Promise<{ token: string; has_account: boolean }> {
    const { email, code } = await validate(earnEmailOtpVerifySchema, input);
    const challenge = await otpService.verifyLatest(PURPOSE, { email }, code);
    const [token, account] = await Promise.all([otpService.grant(challenge), UserModel.exists({ 'auth.email': email })]);
    return { token, has_account: !!account };
  },

  /** The challenge behind a grant, still unspent — checked before anything is written. */
  redeem(token: string): Promise<IOtpChallenge> {
    return otpService.redeemGrant(token, PURPOSE);
  },

  /** Spends a redeemed proof; a second booking racing this one is told the code is used. */
  spend(challenge: IOtpChallenge): Promise<IOtpChallenge> {
    return otpService.consume(String(challenge._id), { purpose: challenge.purpose });
  },
};
