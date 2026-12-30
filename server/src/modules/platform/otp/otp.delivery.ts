import { logs } from '@observability/log';
import {
  INVALID_NUMBER_REASON,
  isAisensyConfigured,
  otpCampaign,
  sendCampaign,
} from '@modules/platform/aisensy/aisensy.gateway';
import { isWhatsappDestination } from '@utils/phone';
import { recordManualSend, WA_OTP_EVENT_KEY } from '@modules/platform/whatsapp/whatsapp.manualLog';
import { communicationsMuted, MUTED_REASON } from '@modules/platform/e2eRun/e2eRun.mute';
import {
  sendEnvAccessOtpEmail,
  sendLoginOtpEmail,
  sendPasswordResetOtpEmail,
  sendVenueKitOtpEmail,
  sendEarnMeetingOtpEmail,
  sendSurveyOtpEmail,
  sendAccountDeletionOtpEmail,
  sendEmailVerificationOtpEmail,
  sendPasswordChangeOtpEmail,
  sendPortalLoginOtpEmail,
} from '@services/email/email.service';
import {
  msg91Identifier,
  msg91SendOtp,
  runtimeMsg91Credentials,
} from '@modules/platform/msg91/msg91.gateway';
import { OTP_TTL_MINUTES } from './otp.constants';
import type { IOtpDelivery, OtpMedium, OtpPurpose } from './otp.model';

export { hasOtpTransport } from './otp.transports';

export interface OtpDeliveryInput {
  medium: OtpMedium;
  phone_extension: string;
  phone_number: string;
  /** Blank for a code addressed to a number. */
  email: string;
  recipient_name: string;
  code: string;
  purpose: OtpPurpose;
  /** The console a sign-in code opens, for the mail that names it. */
  portal?: string;
}

/** AiSensy takes the country code and the number as one run of digits. */
const destinationOf = (input: Readonly<OtpDeliveryInput>): string =>
  `${input.phone_extension}${input.phone_number}`.replaceAll(/\D/g, '');

/** AiSensy records a name against every send and rejects an empty one. */
const nameOf = (input: Readonly<OtpDeliveryInput>): string => input.recipient_name || 'there';

/**
 * What one medium reports back to `otpService`. `request_id` is MSG91's handle
 * on an SMS it really sent — MSG91 made that code, so the id is what a typed
 * code is later checked against. It is kept on the challenge, never returned.
 */
export interface OtpDeliveryOutcome extends IOtpDelivery {
  request_id?: string;
}

const sent = (medium: OtpMedium): IOtpDelivery => ({ medium, status: 'SENT', reason: '' });
const failed = (medium: OtpMedium, reason: string): IOtpDelivery =>
  ({ medium, status: 'FAILED', reason });

/**
 * WhatsApp, over the approved AUTHENTICATION template.
 *
 * The code travels TWICE, which is Meta's own contract for an authentication
 * template rather than belt-and-braces: the body's `{{1}}` is the code the
 * message reads out, and the copy-code button carries the same value in its own
 * `buttons` field. AiSensy rejects a `templateParams` of the wrong length
 * outright ("Template param count mismatch!"), so the button value is NEVER
 * folded into that array — see `campaignPayload`.
 *
 * The campaign name is configuration (Tech portal -> AiSensy -> OTP Campaign
 * Name), because the template behind it is renamed and re-approved at Meta on
 * its own schedule and a redeploy must not be what a new version needs.
 */
async function deliverWhatsApp(input: Readonly<OtpDeliveryInput>): Promise<IOtpDelivery> {
  /*
    A provider that was never configured is NOT a provider that failed.

    Without this, a platform with no AiSensy key reported WhatsApp FAILED while
    SMS reported STUBBED beside it — so `deliberatelyStubbed` was false, no test
    code came back, and every one-time code on a fresh install was a code nobody
    could ever type. `assertDelivered` already says a platform with no key at
    all "is a different thing — nothing is wired yet"; this is the same
    sentence, said at the seam where the decision actually belongs, and it makes
    WhatsApp answer exactly as SMS already does when nothing carries it.

    A key that IS present and then fails is still FAILED below, which is what
    keeps an outage from ever becoming a bypass.
  */
  if (!(await isAisensyConfigured())) {
    return {
      medium: 'WHATSAPP',
      status: 'STUBBED',
      reason: 'No WhatsApp provider is configured yet — use the displayed test code',
    };
  }
  const campaign_name = await otpCampaign();
  const destination = destinationOf(input);
  const startedAt = Date.now();
  // Refused here rather than by AiSensy: its `Invalid Number (HTTP 400)` costs a
  // round trip and tells the person nothing about what to correct.
  if (!isWhatsappDestination(destination)) {
    await recordManualSend({
      key: WA_OTP_EVENT_KEY,
      campaign: campaign_name,
      destination,
      reason: INVALID_NUMBER_REASON,
      duration_ms: 0,
    });
    return failed('WHATSAPP', INVALID_NUMBER_REASON);
  }
  try {
    const submitted_message_id = await sendCampaign({
      campaign_name,
      destination,
      user_name: nameOf(input),
      template_params: [input.code],
      buttons: [{ index: 0, value: input.code }],
      secret_params: true,
    });
    // Filed in the same log every other WhatsApp message lands in, so "my code
    // never arrived" has an answer in Marketing > WhatsApp > Logs. The code
    // itself is never written there — `params` is deliberately left empty.
    await recordManualSend({
      key: WA_OTP_EVENT_KEY,
      campaign: campaign_name,
      destination,
      submitted_message_id,
      duration_ms: Date.now() - startedAt,
    });
    return sent('WHATSAPP');
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'AiSensy rejected the message';
    await recordManualSend({
      key: WA_OTP_EVENT_KEY,
      campaign: campaign_name,
      destination,
      reason,
      duration_ms: Date.now() - startedAt,
    });
    return failed('WHATSAPP', reason);
  }
}

/**
 * Email, over the platform's own mailer, with the mail chosen by the purpose.
 *
 * `sendEmail` REFUSES without throwing — an opted-out recipient, a switched-off
 * template, a channel preference that sends codes elsewhere, an address every
 * mail server rejected — and says so in `skipped`, whose own comment is
 * "callers read `skipped` to decide whether to tell a user their email is on the
 * way". Awaiting it and reporting SENT regardless is how a code nobody could
 * receive still moved the person to the "type the code" screen, with no error
 * anywhere they could see it.
 */
async function deliverEmail(input: Readonly<OtpDeliveryInput>): Promise<IOtpDelivery> {
  const send = EMAIL_SENDERS[input.purpose];
  if (!send) {
    return failed('EMAIL', `No email template is wired for ${input.purpose} codes`);
  }
  try {
    const result = await send({
      to: input.email,
      name: nameOf(input),
      otp: input.code,
      expiresMinutes: String(OTP_TTL_MINUTES),
      portal: input.portal || 'Duncit',
    });
    if (result.skipped) {
      return failed('EMAIL', result.reason || 'The mail was not sent');
    }
    return sent('EMAIL');
  } catch (error) {
    return failed('EMAIL', error instanceof Error ? error.message : 'The mail could not be sent');
  }
}

/**
 * Which mail carries which purpose's code. A purpose absent here cannot ask
 * for EMAIL — the copy in a code's mail says what typing it will DO, so a
 * generic one-size message would promise the wrong thing.
 */
const EMAIL_SENDERS: Partial<Record<OtpPurpose, typeof sendPortalLoginOtpEmail>> = {
  PASSWORD_RESET: sendPasswordResetOtpEmail,
  LOGIN: sendLoginOtpEmail,
  ENV_ACCESS: sendEnvAccessOtpEmail,
  VENUE_KIT_EMAIL: sendVenueKitOtpEmail,
  EARN_MEETING_EMAIL: sendEarnMeetingOtpEmail,
  EXTERNAL_SURVEY_EMAIL: sendSurveyOtpEmail,
  EMAIL_VERIFICATION: sendEmailVerificationOtpEmail,
  EMAIL_CHANGE: sendEmailVerificationOtpEmail,
  PASSWORD_CHANGE: sendPasswordChangeOtpEmail,
  ACCOUNT_DELETION: sendAccountDeletionOtpEmail,
  PORTAL_LOGIN: sendPortalLoginOtpEmail,
};

/**
 * SMS, over MSG91's OTP widget.
 *
 * Unlike the other two mediums, the code is MSG91's, not `input.code`: the
 * widget generates it, sends it and later checks it. What comes back is the
 * request id that check needs, carried to the challenge as `request_id`.
 *
 * An unconfigured widget is STUBBED, exactly as WhatsApp is without an AiSensy
 * key, so a fresh install still gets the displayed test code; a configured one
 * that refuses is FAILED, so an outage never becomes a bypass.
 */
async function deliverSms(input: Readonly<OtpDeliveryInput>): Promise<OtpDeliveryOutcome> {
  const creds = await runtimeMsg91Credentials();
  if (!creds) {
    return {
      medium: 'SMS',
      status: 'STUBBED',
      reason: 'No SMS provider is configured yet — use the displayed test code',
    };
  }
  try {
    const answer = await msg91SendOtp(
      creds,
      msg91Identifier(input.phone_extension, input.phone_number)
    );
    if (!answer.ok) {
      logs.server.warn('otp.delivery', 'deliverSms', {
        msg: 'MSG91 refused the send',
        code: answer.code,
        reason: answer.message,
        purpose: input.purpose,
        // NEVER the full number.
        phone_suffix: input.phone_number.slice(-4),
      });
      return failed('SMS', answer.message);
    }
    return { ...sent('SMS'), request_id: answer.message };
  } catch (error) {
    return failed('SMS', error instanceof Error ? error.message : 'MSG91 could not be reached');
  }
}

/**
 * The ONE seam a one-time code leaves Duncit through.
 *
 * All three mediums are wired: email over the platform mailer, WhatsApp over
 * AiSensy and SMS over MSG91. A phone medium whose provider has no key yet is
 * reported STUBBED and the server hands the fixed development code back to the
 * client — the whole flow above it (challenge, expiry, attempt limit, single
 * use) is the real one either way.
 *
 * Deliberately not `if (isDev)`: that would make the shipped behaviour depend
 * on an environment variable instead of on whether a transport is configured.
 */
export async function deliverOtp(input: Readonly<OtpDeliveryInput>): Promise<OtpDeliveryOutcome> {
  /*
    Held communications, asked before the mediums so no channel slips past.
    A HELD code is FAILED, not STUBBED: holding traffic is not a decision to
    reveal a secret, so muting must never hand a code back. Codes for the e2e
    run account never reach this function — `otpService.request` records those
    for the suite (e2eRun.codes) before any delivery is attempted.
  */
  if (await communicationsMuted()) return { medium: input.medium, status: 'FAILED', reason: MUTED_REASON };

  if (input.medium === 'WHATSAPP') return deliverWhatsApp(input);
  if (input.medium === 'EMAIL') return deliverEmail(input);
  return deliverSms(input);
}
