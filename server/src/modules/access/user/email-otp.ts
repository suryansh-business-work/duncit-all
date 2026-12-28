import crypto from 'node:crypto';

/**
 * How a one-time code is stored and echoed, for every code `otpService` issues.
 *
 * One definition of the hash: a second one that salted differently would write
 * codes the first could never match, and the mismatch would only show as a wrong
 * code against a code the person typed correctly.
 */

/**
 * Salted with the server's signing secret so a stolen store of hashes is
 * not a table of codes: without the secret the six digits cannot be walked.
 */
export const hashOtp = (otp: string) =>
  crypto.createHash('sha256').update(`${otp}:${process.env.JWT_SECRET || 'dev-secret'}`).digest('hex');

/**
 * The code echoed back to the caller outside production, so a developer with
 * no mail transport can still finish the flow. Null in production, always.
 */
export const devOtpEcho = (otp: string) =>
  (process.env.NODE_ENV || 'development') === 'production' ? null : otp;
