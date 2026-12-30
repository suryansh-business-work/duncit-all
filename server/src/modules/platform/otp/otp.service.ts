import { GraphQLError } from 'graphql';
import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { isEmailAddress } from '@utils/email';
import { PHONE_EXTENSION_REGEX, PHONE_NUMBER_REGEX } from '@utils/phone';
import { commPreferenceService } from '@modules/access/commPreference/commPreference.service';
import { devOtpEcho, hashOtp } from '@modules/access/user/email-otp';
import {
  OTP_MAX_ATTEMPTS,
  OTP_PROOF_TTL_MS,
  OTP_RESEND_COOLDOWN_SEC,
  OTP_TTL_MS,
  resendWaitSeconds,
} from './otp.constants';
import { E2E_HELD_REASON, holdRunAccountCode } from '@modules/platform/e2eRun/e2eRun.codes';
import { deliverOtp, type OtpDeliveryInput, type OtpDeliveryOutcome } from './otp.delivery';
import { msg91VerifyOtp, runtimeMsg91Credentials } from '@modules/platform/msg91/msg91.gateway';
import {
  isPhoneMedium,
  OTP_MEDIUMS,
  type IOtpChallenge,
  type IOtpDelivery,
  type OtpMedium,
  type OtpPurpose,
} from './otp.model';
import { otpStore } from './otp.store';

const CODE_LENGTH = 6;

/**
 * The code every stubbed challenge uses.
 *
 * Not a backdoor: it is only ever the answer while `deliverOtp` cannot actually
 * transmit, and in that case the server hands it straight back to the client to
 * type in. The moment ONE medium genuinely sends, the code is random and this
 * constant is unreachable.
 */
const testCode = (): string => process.env.OTP_TEST_CODE || '123456';

const sha = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

/** A cryptographically random numeric code of CODE_LENGTH digits. */
function randomCode(): string {
  const max = 10 ** CODE_LENGTH;
  return String(crypto.randomInt(0, max)).padStart(CODE_LENGTH, '0');
}

const badInput = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** `+91` / `9876543210`, rejected rather than guessed at. */
export function normalizePhone(extension: unknown, number: unknown) {
  const rawExt = String(extension ?? '').trim().replaceAll(/[^\d+]/g, '');
  const digits = String(number ?? '').trim().replaceAll(/\D/g, '');
  // The ONE definition of these two shapes lives in @utils/phone (rule 34).
  if (!PHONE_EXTENSION_REGEX.test(rawExt)) throw badInput('Country code is required');
  if (!PHONE_NUMBER_REGEX.test(digits)) throw badInput('Enter a valid phone number');
  return {
    phone_extension: rawExt.startsWith('+') ? rawExt : `+${rawExt}`,
    phone_number: digits,
  };
}

/** The mailbox a code is addressed to, rejected rather than guessed at. The
 * shape is `@utils/email`'s — the ONE the API accepts anywhere (rule 34). */
export function normalizeEmail(email: unknown): string {
  const value = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isEmailAddress(value)) throw badInput('Enter a valid email address');
  return value;
}

/**
 * Where a code is going.
 *
 * A phone pair OR a mailbox — never both, and which one is decided by the
 * mediums asked for. Password recovery is the flow that made this necessary:
 * the same purpose, the same expiry, the same attempt limit, reached from two
 * channels the person chooses between.
 */
export interface OtpTarget {
  phone_extension?: string | null;
  phone_number?: string | null;
  email?: string | null;
  /** Looked up by this instead of the destination — see `IOtpChallenge.scope`. */
  scope?: string | null;
}

/** What a challenge is stored and found by. */
interface NormalizedTarget {
  phone_extension: string;
  phone_number: string;
  email: string;
  scope: string;
}

/**
 * Validate the destination the requested mediums actually need.
 *
 * Asked per medium rather than "whatever was supplied": a WhatsApp send with a
 * mailbox and no number would otherwise be issued and then silently fail to
 * deliver, and the person would be left waiting for a code nothing sent.
 */
export function normalizeTarget(
  target: Readonly<OtpTarget>,
  mediums: readonly OtpMedium[]
): NormalizedTarget {
  const phone = mediums.some(isPhoneMedium)
    ? normalizePhone(target.phone_extension, target.phone_number)
    : { phone_extension: '', phone_number: '' };
  const email = mediums.includes('EMAIL') ? normalizeEmail(target.email) : '';
  return { ...phone, email, scope: target.scope ?? '' };
}

/**
 * The same normalisation for a LOOKUP, where no mediums are being asked for.
 *
 * Which half to validate is read off which half was supplied, so verifying a
 * code sent to a mailbox does not demand a country code that was never part of
 * the flow.
 */
const normalizeLookup = (target: Readonly<OtpTarget>): NormalizedTarget => {
  if (target.scope) return { phone_extension: '', phone_number: '', email: '', scope: target.scope };
  return normalizeTarget(target, target.email ? ['EMAIL'] : ['WHATSAPP']);
};

/** Only the mediums this platform knows, de-duplicated, never empty. */
function cleanMediums(requested: readonly unknown[] | null | undefined): OtpMedium[] {
  const known = new Set<string>(OTP_MEDIUMS);
  const picked = [...new Set((requested ?? []).map(String))].filter((m) =>
    known.has(m)
  ) as OtpMedium[];
  if (picked.length === 0) throw badInput('Choose at least one way to send the code');
  return picked;
}

export interface OtpRequestInput extends OtpTarget {
  purpose: OtpPurpose;
  /** SMS, WhatsApp, email, or several — the medium IS a parameter, never a
   * second method. */
  mediums: readonly string[];
  /** The name being proven alongside the number, when the flow proves one. */
  recipient_name?: string | null;
  /** Binds the proof to what asked for it (e.g. pod + membership). */
  context?: Record<string, unknown>;
  requested_by?: string | null;
  /** The console a sign-in code opens, named in its mail. */
  portal?: string;
  /**
   * False issues a code nobody is sent. For a door that must answer an unknown
   * address exactly as it answers a known one, waits included.
   */
  deliver?: boolean;
}

export interface PhoneOtpRequestResult {
  challenge_id: string;
  expires_at: string;
  /** Every medium that was asked, with what actually happened to it. */
  deliveries: IOtpDelivery[];
  /** Seconds the caller must wait before asking for another code. */
  resend_after_seconds: number;
  /**
   * The code, echoed back, ONLY while no medium could really carry it. Null the
   * moment a transport is wired — a client must not depend on reading it.
   */
  test_code: string | null;
  /** The code outside production, for the screens that have always echoed it there. Null in production. */
  dev_otp: string | null;
}

/**
 * True when at least one medium really carried the code.
 *
 * Exported because every flow that issues a code has to answer the same
 * question to its own screen — "may I tell this person it is on its way?" — and
 * a second reading of `deliveries` is a second chance to count STUBBED as sent.
 */
export const anyDelivered = (deliveries: readonly IOtpDelivery[]) =>
  deliveries.some((d) => d.status === 'SENT');

/**
 * True when the platform DELIBERATELY did not send the code, so it must be
 * shown instead.
 *
 * Every medium has to be a deliberate stub — a wired-up transport that has no
 * provider (SMS), or the E2E bypass. It is deliberately NOT "nothing was
 * delivered": a code that FAILED to send is a code that went nowhere, not a
 * code the platform chose to reveal, and treating the two the same meant a
 * mailer outage or a bad AiSensy key handed the fixed test code back for any
 * address that asked — including a login code for somebody else's account.
 */
export const deliberatelyStubbed = (deliveries: readonly IOtpDelivery[]) =>
  deliveries.length > 0 && deliveries.every((d) => d.status === 'STUBBED');

/**
 * The mediums that survive the recipient's own channel switches.
 *
 * Honours the CHANNEL preference of whoever owns the NUMBER, which at a pod
 * door is the attendee rather than the host who pressed the button. A number
 * with no account behind it keeps every medium the caller asked for. Refusing
 * when nothing survives is deliberate: sending on a channel somebody switched
 * off would make the switch a lie.
 *
 * Email is not filtered here. It is the platform's own transport and the last
 * channel that cannot be switched off — `commPreferenceService` already refuses
 * to let an account disable its remaining deliverable channel, so a second gate
 * on this side could only lock somebody out of their own password reset.
 */
async function allowedMediums(
  target: Readonly<NormalizedTarget>,
  asked: readonly OtpMedium[]
): Promise<OtpMedium[]> {
  const phoneMediums = asked.filter(isPhoneMedium);
  if (phoneMediums.length === 0) return [...asked];

  const allowed = new Set(
    await commPreferenceService.allowedPhoneMediums(target.phone_number, phoneMediums)
  );
  const mediums = asked.filter((medium) => !isPhoneMedium(medium) || allowed.has(medium));
  if (mediums.length === 0) {
    throw new GraphQLError(
      'This number has switched off one-time codes on every channel we could use.',
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
  return mediums;
}

/**
 * Take the next send slot for this destination, or say how long is left to wait.
 * The wait grows with every code asked for in a row (`OTP_RESEND_LADDER_SEC`).
 */
async function claimSend(purpose: OtpPurpose, target: Readonly<NormalizedTarget>): Promise<number> {
  const claim = await otpStore.claimSend(purpose, target);
  if ('sends' in claim) return claim.sends;
  const seconds = Math.ceil(claim.wait_ms / 1000);
  throw new GraphQLError(`Wait ${seconds}s before asking for another code`, {
    // The number too, so a screen can show its timer without reading the sentence.
    extensions: { code: 'TOO_MANY_REQUESTS', retry_after_seconds: seconds },
  });
}

/** A delivery as it is stored and returned — MSG91's request id stays behind. */
const publicDelivery = ({ medium, status, reason }: OtpDeliveryOutcome): IOtpDelivery => ({
  medium,
  status,
  reason,
});

/** Every field a challenge starts from; the caller adds who it is for and its clock. */
const blankChallenge = (purpose: OtpPurpose, now: Date): Omit<IOtpChallenge, '_id' | 'expires_at'> => ({
  purpose,
  mediums: [],
  deliveries: [],
  phone_extension: '',
  phone_number: '',
  email: '',
  scope: '',
  recipient_name: '',
  code_hash: '',
  sms_request_id: '',
  grant_hash: '',
  code_expires_at: null,
  attempts: 0,
  send_count: 0,
  verified_at: null,
  consumed_at: null,
  last_sent_at: now,
  context: {},
  requested_by: null,
  created_at: now,
  updated_at: now,
});

/**
 * Fan one code out over its mediums. A code for the e2e run account is recorded for
 * the suite and not sent, and reported SENT so every screen reads exactly as it does
 * in production.
 */
async function carry(
  mediums: readonly OtpMedium[],
  message: Readonly<Omit<OtpDeliveryInput, 'medium'>>
): Promise<OtpDeliveryOutcome[]> {
  if (await holdRunAccountCode(message)) {
    return mediums.map((medium) => ({ medium, status: 'SENT', reason: E2E_HELD_REASON }));
  }
  return Promise.all(mediums.map((medium) => deliverOtp({ medium, ...message })));
}

/**
 * Whether `supplied` is this challenge's code.
 *
 * Our own hash first: that is the code WhatsApp or email carried, or the test
 * code. Then, only when an SMS really went out, MSG91 — it generated that code,
 * so it is the only one that can say whether it is right. A MSG91 outage throws
 * from the gateway before an attempt is counted, so it never burns a guess.
 */
async function codeMatches(doc: IOtpChallenge, supplied: string): Promise<boolean> {
  // The bare sha256 is what codes issued before the salted hash were stored as.
  if (doc.code_hash === hashOtp(supplied) || doc.code_hash === sha(supplied)) return true;
  if (!doc.sms_request_id) return false;
  const creds = await runtimeMsg91Credentials();
  if (!creds) return false;
  const answer = await msg91VerifyOtp(creds, doc.sms_request_id, supplied);
  if (!answer.ok) {
    logs.server.info('otp.service', 'codeMatches', {
      msg: 'MSG91 rejected the code',
      code: answer.code,
      reason: answer.message,
      challenge_id: String(doc._id),
    });
  }
  return answer.ok;
}

/**
 * The one way Duncit issues and checks a one-time code.
 *
 * Every flow that needs a phone or a mailbox proved goes through here and passes
 * the medium as an argument. There is deliberately no second `verifyOtp`
 * anywhere: a duplicated one drifts on exactly the parts that matter (expiry,
 * attempt limit, single use) and each copy has to be fixed separately.
 *
 * Codes are kept in Redis with the database behind it — see `otp.store`.
 */
export const otpService = {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SEC,

  /** Issue a code and fan it out over every requested medium. */
  async request(input: Readonly<OtpRequestInput>): Promise<PhoneOtpRequestResult> {
    const asked = cleanMediums(input.mediums);
    const target = normalizeTarget(input, asked);
    const mediums = await allowedMediums(target, asked);

    const sends = await claimSend(input.purpose, target);
    // Re-asking replaces the previous code rather than stacking a second live
    // one, so "the last SMS" is always the only one that works.
    const previous = await otpStore.findLive(input.purpose, target);

    const recipient_name = String(input.recipient_name ?? '').trim();
    // Provisional: the real code depends on whether anything could carry it.
    const candidate = randomCode();
    const outcomes =
      input.deliver === false
        ? []
        : await carry(mediums, { ...target, recipient_name, code: candidate, purpose: input.purpose, portal: input.portal });
    const deliveries = outcomes.map(publicDelivery);
    // MSG91 made the SMS code; its request id is how that code is checked.
    const sms_request_id = outcomes.find((d) => d.request_id)?.request_id ?? '';
    const stubbed = deliberatelyStubbed(deliveries);
    const code = stubbed ? testCode() : candidate;

    // Nothing went out, so this try does not lengthen the wait for the next one.
    const undelivered = outcomes.length > 0 && !stubbed && !anyDelivered(deliveries);
    if (undelivered) await otpStore.releaseSend(input.purpose, target);

    const now = new Date();
    const expires_at = new Date(now.getTime() + OTP_TTL_MS);
    // Everything starts fresh: a new code deserves its own guesses, and a resend
    // revokes the grant the previous code earned — two live grants on one
    // challenge is two chances to set a password from one proof.
    const challenge: IOtpChallenge = {
      ...blankChallenge(input.purpose, now),
      _id: previous?._id ?? new Types.ObjectId(),
      store: previous?.store,
      mediums: outcomes.length > 0 ? mediums : [],
      deliveries,
      ...target,
      recipient_name,
      code_hash: hashOtp(code),
      sms_request_id,
      expires_at,
      send_count: undelivered ? sends - 1 : sends,
      context: input.context ?? {},
      requested_by: input.requested_by ? new Types.ObjectId(input.requested_by) : null,
    };
    await otpStore.save(challenge);

    return {
      challenge_id: String(challenge._id),
      expires_at: expires_at.toISOString(),
      deliveries,
      resend_after_seconds: undelivered ? OTP_RESEND_COOLDOWN_SEC : resendWaitSeconds(sends),
      test_code: stubbed ? code : null,
      dev_otp: devOtpEcho(code),
    };
  },

  /**
   * Check a code against a named challenge and mark it verified.
   *
   * Every rejection costs an attempt, including a bad code on a challenge that
   * was already verified — otherwise an unlimited number of guesses is
   * available the moment somebody gets one right.
   */
  async verify(challengeId: string, code: string): Promise<IOtpChallenge> {
    const doc = await otpStore.findById(challengeId);
    if (!doc) throw badInput('That code request has expired — send a new one');
    return this.check(doc, code);
  },

  /** Verify against the newest live challenge for a purpose + destination. */
  async verifyLatest(
    purpose: OtpPurpose,
    target: Readonly<OtpTarget>,
    code: string
  ): Promise<IOtpChallenge> {
    const doc = await otpStore.findLive(purpose, normalizeLookup(target));
    if (!doc) throw badInput('That code request has expired — send a new one');
    return this.check(doc, code);
  },

  /** The shared gate both verify paths run. */
  async check(doc: IOtpChallenge, code: string): Promise<IOtpChallenge> {
    if (doc.consumed_at) throw badInput('That code has already been used');
    // Accepting a code moves `expires_at` on for the proof; the code keeps its own end.
    const codeEnds = doc.code_expires_at ?? doc.expires_at;
    if (Math.min(codeEnds.getTime(), doc.expires_at.getTime()) <= Date.now()) {
      throw badInput('That code has expired — send a new one');
    }
    // Counted before it is checked and handed back when it was right, so guesses
    // sent at the same moment can never share one attempt.
    const attempts = await otpStore.takeAttempt(doc);
    if (attempts > OTP_MAX_ATTEMPTS) {
      throw new GraphQLError('Too many wrong codes — send a new one', {
        extensions: { code: 'TOO_MANY_REQUESTS' },
      });
    }
    const supplied = String(code ?? '').trim();
    let right: boolean;
    try {
      right = supplied !== '' && (await codeMatches(doc, supplied));
    } catch (error) {
      await otpStore.giveBackAttempt(doc);
      throw error;
    }
    if (!right) {
      const left = OTP_MAX_ATTEMPTS - attempts;
      throw badInput(left > 0 ? `Incorrect code — ${left} attempts left` : 'Incorrect code');
    }
    await otpStore.giveBackAttempt(doc);
    const now = new Date();
    await otpStore.accept(doc, {
      verified_at: now,
      code_expires_at: codeEnds,
      expires_at: new Date(now.getTime() + OTP_PROOF_TTL_MS),
    });
    return doc;
  },

  /**
   * Mint the one-shot grant that carries a verified code to the step that
   * spends it.
   *
   * Password recovery proves the code on one screen and sets the password on
   * the next, so something has to survive between them. The challenge id alone
   * will not do: an ObjectId is a timestamp plus a counter, and a step that
   * accepted one would be openable by anybody who could guess it. What comes
   * back is `<challenge id>.<32 random bytes>`, and only the sha256 of the
   * second half is stored.
   */
  async grant(doc: IOtpChallenge): Promise<string> {
    const secret = crypto.randomBytes(32).toString('hex');
    await otpStore.setGrant(doc, sha(secret));
    return `${String(doc._id)}.${secret}`;
  },

  /**
   * Record a number that somebody OTHER than a code has already proven, and
   * mint the grant for it.
   *
   * Truecaller verifies the SIM a person is signing in from; once the server
   * has checked that verification itself, asking for a second code to the same
   * number proves nothing new. The challenge is written already verified, with
   * a random code nobody is ever told, so every step after this one —
   * `redeemGrant`, `consume`, the number re-check — is the unchanged path a
   * typed code takes. `attested_by` in the context says where the proof came
   * from for anybody reading the row later.
   */
  async attest(
    purpose: OtpPurpose,
    target: Readonly<{ phone_extension: string; phone_number: string }>,
    context: Readonly<Record<string, unknown>>
  ): Promise<{ challenge: IOtpChallenge; token: string }> {
    const now = new Date();
    const challenge: IOtpChallenge = {
      ...blankChallenge(purpose, now),
      _id: new Types.ObjectId(),
      ...target,
      code_hash: hashOtp(crypto.randomBytes(32).toString('hex')),
      expires_at: new Date(now.getTime() + OTP_PROOF_TTL_MS),
      verified_at: now,
      context: { ...context },
    };
    await otpStore.save(challenge);
    return { challenge, token: await this.grant(challenge) };
  },

  /**
   * Trade a grant back for the challenge it was minted on.
   *
   * Every condition `consume` checks is checked again here, because a grant is
   * the thing an attacker would hold: a challenge that has since expired, been
   * spent, or had its code re-sent must not still open the door.
   */
  async redeemGrant(token: string, purpose: OtpPurpose): Promise<IOtpChallenge> {
    const invalid = () => badInput('That verification has expired — start again');
    const [id, secret] = String(token ?? '').split('.');
    if (!id || !secret) throw invalid();
    const doc = await otpStore.findById(id);
    if (doc?.purpose !== purpose || !doc.grant_hash) throw invalid();
    if (!doc.verified_at || doc.consumed_at) throw invalid();
    if (doc.expires_at.getTime() <= Date.now()) throw invalid();
    // Constant-time: the hashes are the same length, so a byte-by-byte compare
    // would leak how much of a guessed secret was right.
    const supplied = Buffer.from(sha(secret));
    const stored = Buffer.from(doc.grant_hash);
    if (supplied.length !== stored.length || !crypto.timingSafeEqual(supplied, stored)) {
      throw invalid();
    }
    return doc;
  },

  /**
   * Spend a verified challenge.
   *
   * Separate from `verify` because the two happen at different moments: the
   * host proves the number, then presses Mark attendance. Single use is the
   * point — one proof must mark one person.
   */
  async consume(
    challengeId: string,
    expected: Readonly<{ purpose: OtpPurpose; match?: (c: IOtpChallenge) => boolean }>
  ): Promise<IOtpChallenge> {
    const doc = await otpStore.findById(challengeId);
    if (doc?.purpose !== expected.purpose) throw badInput('Verify the phone number first');
    if (!doc.verified_at) throw badInput('Verify the phone number first');
    if (doc.consumed_at) throw badInput('That verification has already been used');
    if (doc.expires_at.getTime() <= Date.now()) {
      throw badInput('That verification has expired — verify the number again');
    }
    if (expected.match && !expected.match(doc)) {
      throw badInput('That verification was for a different person');
    }
    /*
      The spend itself is ONE conditional write, not the read above followed by
      a save.

      The checks are there to say WHY a code was refused, and they read a
      snapshot: two requests arriving together — a double-tapped button, a
      client that retried a response it never saw — both find `consumed_at`
      empty and both would go on to set it, and one code would have opened two
      doors. Making the flip itself the test closes that window. Whoever
      gets there first is the one spend; everybody after gets
      nothing back and is told the code is used, which is what they would have
      been told had they arrived a moment later.

      The account that gets created behind this is protected by its own unique
      index; this is what stops the collision ever being reached.
    */
    const consumed_at = new Date();
    if (!(await otpStore.consume(doc, consumed_at))) {
      throw badInput('That verification has already been used');
    }
    const spent: IOtpChallenge = { ...doc, consumed_at };
    logs.server.info('otp.service', 'consume', {
      msg: 'one-time code spent',
      purpose: spent.purpose,
      challenge_id: String(spent._id),
    });
    return spent;
  },
};
