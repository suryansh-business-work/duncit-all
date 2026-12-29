/**
 * `userService` — emailed one-time codes: email verification, portal sign-in,
 * password reset/change and account-deletion confirmation. Composed into
 * `userService` in user.service.ts.
 */
import bcrypt from 'bcryptjs';
import { GraphQLError } from 'graphql';
import { UserModel } from './user.model';
import { acceptAccountCode, sendAccountCode, type AccountPhone, type CodeRequestResult } from './account-code';
import { isAccountLocked } from '@modules/access/accountDeletion/accountDeletion.lock';
import { userAuditService } from '@modules/access/userAudit/userAudit.service';
import type {
  RequestPasswordResetDTO,
  ResetPasswordDTO,
  RequestPasswordChangeDTO,
  ChangePasswordDTO,
} from '@modules/access/auth/auth.validator';
import { assertPortalLogin, signInClaimFor } from '@modules/portals';
import { twoFactorService } from '@modules/access/auth/two-factor/two-factor.service';
import { passwordResetService } from '@modules/access/auth/password-reset.service';
import { noteSignIn, type SignInContext } from './user.signin';
import { sendPasswordChangedEmail } from '@services/email/email.service';
import { OTP_RESEND_COOLDOWN_SEC } from '@modules/platform/otp/otp.constants';
import { anyDelivered, otpService } from '@modules/platform/otp/otp.service';
import { logs } from '@observability/log';
import { authPayload, toPublic } from './user.public';

/** One live code per console: a code for Finance and one for HR do not replace each other. */
const portalLoginScope = (email: string, portalKey: string) => `${email}|${portalKey}`;

/** The seconds left when a code was refused for being asked too soon; null for any other error. */
function waitLeft(error: unknown): number | null {
  const seconds = error instanceof GraphQLError ? error.extensions.retry_after_seconds : null;
  return typeof seconds === 'number' ? seconds : null;
}

/** The gate the password login ends with: an active, unsealed account with a role for this console. */
async function mayUsePortal(user: any, portalKey: string): Promise<boolean> {
  if (!user || isAccountLocked(String(user._id)) || user.metadata?.status !== 'ACTIVE') return false;
  const { roles } = (await toPublic(user)) as { roles: string[] };
  try {
    assertPortalLogin(portalKey, roles);
    return true;
  } catch {
    return false;
  }
}

/**
 * Where a deletion code goes, and what it is checked against: the account's
 * email, else its proved WhatsApp number (a phone-only signup has no mailbox).
 * Null when the account has neither.
 */
function deletionCodeTarget(user: any): {
  email?: string;
  phone?: AccountPhone;
  target: { email?: string } & Partial<AccountPhone>;
} | null {
  const email = user.auth?.email;
  if (email) return { email, target: { email } };
  const whatsapp = user.communication?.whatsapp;
  // Without its dial code a number cannot be messaged, so it is no target.
  if (!whatsapp?.extension || !whatsapp.number || !whatsapp.verified_at) return null;
  const phone = { phone_extension: whatsapp.extension, phone_number: whatsapp.number };
  return { phone, target: phone };
}

export const userCredentialMethods = {
  async requestEmailVerificationOtp(user_id: string): Promise<CodeRequestResult> {
    const user = await UserModel.findById(user_id);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    if (!user.auth?.email) {
      throw new GraphQLError('Add an email address before requesting OTP', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    if (user.auth?.is_email_verified) {
      return { ok: true, dev_otp: null, expires_at: null, resend_after_seconds: OTP_RESEND_COOLDOWN_SEC };
    }
    return sendAccountCode({
      purpose: 'EMAIL_VERIFICATION',
      user_id,
      email: user.auth.email,
      first_name: user.profile?.first_name,
    });
  },

  async verifyEmailVerificationOtp(user_id: string, otp: string) {
    const code = String(otp || '').trim();
    if (!/^\d{6}$/.test(code)) {
      throw new GraphQLError('Enter the 6 digit OTP', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const user = await UserModel.findById(user_id);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    if (user.auth?.is_email_verified) return toPublic(user);
    const accepted = await acceptAccountCode({
      purpose: 'EMAIL_VERIFICATION',
      user_id,
      code,
      target: { email: user.auth?.email },
    });
    await accepted.spend();
    await UserModel.updateOne({ _id: user._id }, { $set: { 'auth.is_email_verified': true } });
    const fresh = await UserModel.findById(user_id);
    await userAuditService.record({ userId: user_id, before: user, after: fresh });
    return toPublic(fresh);
  },

  /**
   * Email a one-time code for signing in to a console.
   *
   * The gate runs BEFORE the send, and it is the same one the password login
   * ends with: the address must belong to an active account that already holds
   * a role for this portal. A code is not a second way in — it is the same door
   * with a different key, so it may not open anything a password would not.
   *
   * Refusals are deliberately identical whatever the reason. "No such account",
   * "not active" and "no access to Finance" told apart would make this page a
   * directory of who works here and what they can reach.
   */
  async requestPortalLoginOtp(input: {
    email: string;
    portal_key?: string | null;
  }): Promise<CodeRequestResult> {
    const email = String(input.email || '').trim().toLowerCase();
    const portalKey = String(input.portal_key || '').trim();
    const user = await UserModel.findOne({ 'auth.email': email });
    const allowed = await mayUsePortal(user, portalKey);
    try {
      /*
        An address that may not sign in goes through the same request, with a code
        nobody is sent: the answer, the expiry and the growing wait before another
        one are then the same for every address.
      */
      const issued = await otpService.request({
        purpose: 'PORTAL_LOGIN',
        mediums: ['EMAIL'],
        email,
        scope: portalLoginScope(email, portalKey),
        portal: portalKey,
        recipient_name: allowed ? user?.profile?.first_name : '',
        context: { user_id: allowed ? String(user?._id) : '' },
        deliver: allowed,
      });
      if (allowed && !anyDelivered(issued.deliveries)) {
        logs.server.warn('user.credentials', 'requestPortalLoginOtp', {
          msg: 'the sign-in code did not go out',
          portal: portalKey,
          reason: issued.deliveries.map((delivery) => delivery.reason).join('; '),
        });
      }
      return {
        ok: true,
        dev_otp: allowed ? issued.dev_otp : null,
        expires_at: issued.expires_at,
        resend_after_seconds: issued.resend_after_seconds,
      };
    } catch (error) {
      // Asked again too soon: the code already sent still works, and the screen
      // only needs to know how long to wait.
      const seconds = waitLeft(error);
      if (seconds === null) throw error;
      return { ok: true, dev_otp: null, expires_at: null, resend_after_seconds: seconds };
    }
  },

  /**
   * Trade a correct code for the same session a password would have produced.
   *
   * The code is spent as soon as it is right, whether or not the rest succeeds, and
   * a wrong one costs one of the few guesses every code has. The portal it was issued for is checked too, so a code emailed for the one
   * console this person can reach cannot be typed into another.
   */
  async loginWithPortalOtp(
    input: { email: string; otp: string; portal_key?: string | null },
    signIn?: SignInContext
  ) {
    const email = String(input.email || '').trim().toLowerCase();
    const code = String(input.otp || '').trim();
    const portalKey = String(input.portal_key || '').trim();
    const invalid = () =>
      new GraphQLError('Invalid or expired code', { extensions: { code: 'UNAUTHENTICATED' } });

    const user = await UserModel.findOne({ 'auth.email': email });
    if (!user) throw invalid();
    try {
      const accepted = await acceptAccountCode({
        purpose: 'PORTAL_LOGIN',
        user_id: String(user._id),
        code,
        target: { scope: portalLoginScope(email, portalKey) },
        legacy: { 'auth.portal_login_otp_portal': portalKey },
      });
      await accepted.spend();
    } catch (error) {
      logs.server.info('user.credentials', 'loginWithPortalOtp', { portal: portalKey, error });
      throw invalid();
    }

    // Checked after the code is spent, so a sealed account cannot be told apart
    // from a wrong code by how quickly it answers.
    if (isAccountLocked(String(user._id))) throw invalid();
    if ((user as any).metadata?.status !== 'ACTIVE') {
      throw new GraphQLError('Account is not active', { extensions: { code: 'FORBIDDEN' } });
    }
    // An emailed code is the FIRST factor here, not a second one: an account
    // with an authenticator app on is asked for that code as well.
    await twoFactorService.requireForPortal(user, { provider: 'EMAIL', portalKey });
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { 'auth.last_login_provider': 'EMAIL', 'auth.last_login_at': new Date() } }
    );
    const fresh = await UserModel.findById(user._id);
    const payload = await authPayload(fresh, await signInClaimFor(portalKey, signIn));
    // Checked again on the way in: roles can be revoked between the code being
    // sent and it being typed, and this is the moment that grants the session.
    assertPortalLogin(portalKey, payload.user.roles);
    noteSignIn(fresh as any, signIn ?? {}).catch(() => undefined);
    return payload;
  },

  /*
    Deprecated, and kept only for app builds already on people's phones: the
    email-only step one of password recovery.

    It issues through `passwordResetService` — the same challenge
    requestPasswordResetCode opens — so the code it sends is held to that flow's
    expiry, resend cooldown and wrong-code limit. The older per-user hash this
    used to write had no attempt limit at all. An unregistered, password-less or
    sealed account is still reported as unregistered and sent nothing.
  */
  async requestPasswordResetOtp(input: RequestPasswordResetDTO) {
    const result = await passwordResetService.request({ channel: 'EMAIL', email: input.email });
    return { ok: result.ok, registered: result.registered, dev_otp: result.test_code };
  },

  /*
    Deprecated: the code and the new password in one call. Still served for
    older app builds, but as nothing more than steps two and three of the
    current flow run back to back — so a wrong code costs an attempt, a used or
    burnt code is refused, and success ends every session the old password
    opened (`security.sessions_invalidated_at` + the session seal), with the
    same messages the current screens show.
  */
  async resetPasswordWithOtp(input: ResetPasswordDTO) {
    const { reset_token } = await passwordResetService.verify({
      channel: 'EMAIL',
      email: input.email,
      otp: input.otp,
    });
    return passwordResetService.complete({ reset_token, new_password: input.new_password });
  },

  // Auth-required: step one of setting the account password. An account that
  // has a password proves it here; a Google-signup account has none to prove
  // and is CREATING its first. Either way it ends with a confirmation OTP.
  async requestPasswordChangeOtp(user_id: string, input: RequestPasswordChangeDTO) {
    const user = await UserModel.findById(user_id).select('+auth.password');
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    const stored = (user as any).auth?.password as string | undefined;
    /*
      A Google-signup account has no password, so this flow CREATES its first
      one: there is nothing to compare against and the emailed code is the whole
      proof. Only when a hash already exists does the old password have to be
      shown — which is why the client never sends one it does not have.
    */
    if (stored) {
      const supplied = input.current_password ?? '';
      const ok = supplied ? await bcrypt.compare(supplied, stored) : false;
      if (!ok) {
        throw new GraphQLError('Current password is incorrect', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    }
    const email = user.auth?.email;
    if (!email) {
      throw new GraphQLError('Add an email address before changing your password', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return sendAccountCode({
      purpose: 'PASSWORD_CHANGE',
      user_id,
      email,
      first_name: user.profile?.first_name,
    });
  },

  /** Re-verify the signed-in user's OWN email + password to authorize a sensitive
   * action (e.g. a developer hard-delete). Throws on any mismatch. Google-only
   * accounts (no password) cannot confirm this way — same as password change. */
  async assertPasswordConfirmation(user_id: string, email: string, password: string) {
    const user = await UserModel.findById(user_id).select('+auth.password');
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    const stored = (user as any).auth?.password as string | undefined;
    if (!stored) {
      throw new GraphQLError('This account uses Google sign-in and has no password to confirm with.', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const accountEmail = String(user.auth?.email ?? '').toLowerCase();
    if (email?.trim().toLowerCase() !== accountEmail) {
      throw new GraphQLError('The email does not match your account', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const ok = await bcrypt.compare(String(password ?? ''), stored);
    if (!ok) {
      throw new GraphQLError('Password is incorrect', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    return true;
  },

  // Auth-required: confirm the OTP from requestPasswordChangeOtp and set the new
  // password. On success the OTP is spent and password_changed_at set.
  async changePasswordWithOtp(user_id: string, input: ChangePasswordDTO) {
    const code = String(input.otp || '').trim();
    const user = await UserModel.findById(user_id).select('+auth.password');
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    const accepted = await acceptAccountCode({
      purpose: 'PASSWORD_CHANGE',
      user_id,
      code,
      target: { email: user.auth?.email },
    });
    // Re-setting the same password is not a change: the OTP is already proven
    // here, so this is the last gate before the hash is written.
    const currentHash = (user as any).auth?.password as string | undefined;
    if (currentHash && (await bcrypt.compare(input.new_password, currentHash))) {
      throw new GraphQLError('New password must be different from your current password', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    await accepted.spend();
    const hashed = await bcrypt.hash(input.new_password, 10);
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { 'auth.password': hashed, 'security.password_changed_at': new Date() } }
    );
    await sendPasswordChangedEmail(
      (user as any).auth?.email ?? '',
      (user as any).profile?.first_name ?? ''
    );
    return true;
  },

  // Auth-required: send a confirmation OTP before self-serve account deletion.
  async requestAccountDeletionOtp(user_id: string) {
    const user = await UserModel.findById(user_id);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    const to = deletionCodeTarget(user);
    if (!to) {
      throw new GraphQLError('Add an email address or verify your WhatsApp number before deleting your account', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return sendAccountCode({
      purpose: 'ACCOUNT_DELETION',
      user_id,
      email: to.email,
      phone: to.phone,
      first_name: user.profile?.first_name,
    });
  },

  /**
   * Check and spend the emailed account-deletion code, answering the user doc.
   *
   * All that is left here of the old self-serve delete. Deleting an account is
   * no longer something this service does: it reaches into every collection the
   * member appears in and cannot be undone, so it is queued as a request and a
   * human in the Tech portal carries it out. What has NOT changed is the proof
   * required to ask, which is this — a member's proof, not the queue's business.
   *
   * Single use: one code files one request.
   */
  async consumeAccountDeletionOtp(user_id: string, otp: string) {
    const code = String(otp || '').trim();
    const user = await UserModel.findById(user_id);
    if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    const accepted = await acceptAccountCode({
      purpose: 'ACCOUNT_DELETION',
      user_id,
      code,
      // No destination means no code was ever sent, which reads as an expired one.
      target: deletionCodeTarget(user)?.target ?? {},
    });
    await accepted.spend();
    return user;
  },
};
