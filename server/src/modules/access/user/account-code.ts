import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import type { OtpPurpose } from '@modules/platform/otp/otp.model';
import { anyDelivered, otpService } from '@modules/platform/otp/otp.service';
import { UserModel } from './user.model';
import { hashOtp } from './email-otp';

/**
 * The codes a signed-in account is emailed — verify or change its address, set its
 * password, ask to be deleted — over the shared `otpService`, which owns expiry,
 * the resend waits, the attempt limit and single use.
 */
export type AccountCodePurpose = Extract<
  OtpPurpose,
  'EMAIL_VERIFICATION' | 'EMAIL_CHANGE' | 'PASSWORD_CHANGE' | 'ACCOUNT_DELETION' | 'PORTAL_LOGIN'
>;

/** What `OtpRequestResult` answers. */
export interface CodeRequestResult {
  ok: boolean;
  dev_otp: string | null;
  expires_at: string | null;
  resend_after_seconds: number;
}

/** A WhatsApp number a code can go to when the account has no mailbox. */
export interface AccountPhone {
  phone_extension: string;
  phone_number: string;
}

/**
 * Send a code to `email`, or over WhatsApp to `phone` for an account with no
 * address. Throws when it could not be sent, so no screen waits for one that is
 * not coming.
 */
export async function sendAccountCode(input: {
  purpose: AccountCodePurpose;
  user_id: string;
  email?: string;
  phone?: AccountPhone;
  first_name?: string | null;
  scope?: string;
}): Promise<CodeRequestResult> {
  const issued = await otpService.request({
    purpose: input.purpose,
    mediums: input.email ? ['EMAIL'] : ['WHATSAPP'],
    email: input.email,
    ...input.phone,
    scope: input.scope,
    recipient_name: input.first_name,
    context: { user_id: input.user_id },
    requested_by: input.user_id,
  });
  if (!anyDelivered(issued.deliveries)) {
    logs.server.warn('account-code', 'send', {
      msg: 'the code did not go out',
      purpose: input.purpose,
      reason: issued.deliveries.map((delivery) => delivery.reason).join('; '),
    });
    // Outside production the code is echoed, so a machine with no mailer can still finish.
    if (!issued.dev_otp) {
      throw new GraphQLError('We could not send the code right now. Please try again in a few minutes.', {
        extensions: { code: 'OTP_DELIVERY_FAILED' },
      });
    }
  }
  return {
    ok: true,
    dev_otp: issued.dev_otp,
    expires_at: issued.expires_at,
    resend_after_seconds: issued.resend_after_seconds,
  };
}

/**
 * Where each code was kept on the user document before `otpService` issued them.
 * Read only so a code mailed just before that release still works when it is typed
 * after it; nothing writes these any more, so ten minutes later they are all expired.
 */
const LEGACY_FIELD: Record<AccountCodePurpose, string> = {
  EMAIL_VERIFICATION: 'auth.email_verification_otp',
  EMAIL_CHANGE: 'auth.email_change_otp',
  PASSWORD_CHANGE: 'auth.password_change_otp',
  ACCOUNT_DELETION: 'auth.account_deletion_otp',
  PORTAL_LOGIN: 'auth.portal_login_otp',
};

export interface AccountCodeInput {
  purpose: AccountCodePurpose;
  user_id: string;
  code: string;
  /** What the code was issued for: the mailbox, the number, or the scope that stands in for them. */
  target: { email?: string | null; scope?: string } & Partial<AccountPhone>;
  /** What else a code from before the move must have been issued for. */
  legacy?: Record<string, unknown>;
}

/** A code that was right, not yet spent. `email` is the address it was sent to. */
export interface AcceptedCode {
  email: string;
  spend: () => Promise<void>;
}

async function acceptLegacyCode(input: AccountCodeInput): Promise<AcceptedCode | null> {
  const field = LEGACY_FIELD[input.purpose];
  const live = {
    _id: input.user_id,
    [`${field}_hash`]: hashOtp(input.code),
    [`${field}_expires_at`]: { $gt: new Date() },
    ...input.legacy,
  };
  if (!(await UserModel.exists(live))) return null;
  return {
    email: input.target.email ?? '',
    spend: async () => {
      await UserModel.updateOne(live, { $unset: { [`${field}_hash`]: '', [`${field}_expires_at`]: '' } });
    },
  };
}

/** Check a typed code. Spending it is separate, for a flow with one more thing to refuse first. */
export async function acceptAccountCode(input: AccountCodeInput): Promise<AcceptedCode> {
  // No address, no number and nothing standing in for one: no code can have been sent.
  if (!input.target.email && !input.target.phone_number && !input.target.scope) {
    throw new GraphQLError('That code request has expired — send a new one', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  try {
    const challenge = await otpService.verifyLatest(input.purpose, input.target, input.code);
    return {
      email: challenge.email,
      spend: async () => {
        await otpService.consume(String(challenge._id), {
          purpose: input.purpose,
          match: (c) => c.context.user_id === input.user_id,
        });
      },
    };
  } catch (error) {
    const legacy = await acceptLegacyCode(input);
    if (legacy) return legacy;
    throw error;
  }
}
