import type { OtpAnswer } from '@duncit/utils';
import { gqlRequest } from './api';
import { REQUEST_WHATSAPP_OTP, VERIFY_EMAIL_OTP, VERIFY_WHATSAPP_OTP, type EmailProof } from './operations';

/**
 * The code checks behind the email and WhatsApp steps. Each resolves the proof
 * the booking needs, or rejects with the server's sentence (`fallback` when the
 * request never got an answer).
 */

export interface PhoneNumber {
  phone_extension: string;
  phone_number: string;
}

/** Checks the emailed code; the proof it resolves is what lets the booking be written. */
export async function verifyEmailCode(url: string, email: string, code: string, fallback: string): Promise<EmailProof> {
  const data = await gqlRequest<{ verifyEarnMeetingEmailOtp: EmailProof }>(url, VERIFY_EMAIL_OTP, { input: { email, code } }, fallback);
  return data.verifyEarnMeetingEmailOtp;
}

/** What a send answers: its clocks, and the code itself only where the server runs in test mode. */
export type WhatsAppOtpSent = OtpAnswer & { dev_otp: string | null };

/** Sends the signup WhatsApp code. */
export async function requestWhatsAppCode(url: string, phone: PhoneNumber, email: string, fallback: string): Promise<WhatsAppOtpSent> {
  const data = await gqlRequest<{ requestSignupWhatsAppOtp: WhatsAppOtpSent }>(url, REQUEST_WHATSAPP_OTP, { ...phone, email }, fallback);
  return data.requestSignupWhatsAppOtp;
}

/** Checks the WhatsApp code and resolves the token that proves the number. */
export async function verifyWhatsAppCode(url: string, phone: PhoneNumber, otp: string, fallback: string): Promise<string> {
  const data = await gqlRequest<{ verifySignupWhatsAppOtp: { whatsapp_token: string } }>(url, VERIFY_WHATSAPP_OTP, { ...phone, otp }, fallback);
  return data.verifySignupWhatsAppOtp.whatsapp_token;
}
