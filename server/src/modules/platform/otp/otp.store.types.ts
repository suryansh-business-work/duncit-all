import type { IOtpChallenge, OtpPurpose } from './otp.model';

/** What a challenge is found by: its scope, else its mailbox, else its number. */
export interface OtpLookup {
  phone_number: string;
  email: string;
  scope: string;
}

export const lookupKey = (target: Readonly<OtpLookup>): string =>
  target.scope || target.email || target.phone_number;

/** A send slot: which code in a row this is, or how long is left to wait for one. */
export type SendClaim = { sends: number } | { wait_ms: number };

/** Codes sent and accepted in the last hour, for Analytics. */
export interface RecentOtpCounts {
  sent: number;
  verified: number;
  channels: Map<string, number>;
}

/** What accepting a code writes. */
export type OtpProof = Pick<IOtpChallenge, 'verified_at' | 'code_expires_at' | 'expires_at'>;

/**
 * Where challenges live. Redis is the store; the database implements the same
 * contract for when Redis cannot be reached (`otp.store`).
 */
export interface OtpStore {
  /** Take the next send slot for a destination, or learn how long is left to wait. */
  claimSend(purpose: OtpPurpose, target: Readonly<OtpLookup>): Promise<SendClaim>;
  /** A code that never went out does not lengthen the next wait. */
  releaseSend(purpose: OtpPurpose, target: Readonly<OtpLookup>): Promise<void>;
  /** Store a challenge, replacing the one with the same id and everything counted on it. */
  save(challenge: IOtpChallenge): Promise<void>;
  findById(id: string): Promise<IOtpChallenge | null>;
  /** The newest unspent, unexpired challenge for a purpose and destination. */
  findLive(purpose: OtpPurpose, target: Readonly<OtpLookup>): Promise<IOtpChallenge | null>;
  /** Count a guess BEFORE it is checked, so guesses sent together cannot share one. Returns the total. */
  takeAttempt(challenge: IOtpChallenge): Promise<number>;
  giveBackAttempt(challenge: IOtpChallenge): Promise<void>;
  /** The code was right: start the proof's clock and end the resend waits. */
  accept(challenge: IOtpChallenge, proof: OtpProof): Promise<void>;
  setGrant(challenge: IOtpChallenge, grant_hash: string): Promise<void>;
  /** Spend it. True for exactly one caller. */
  consume(challenge: IOtpChallenge, at: Date): Promise<boolean>;
  /** The numbers one proved mailbox asked to text within the last hour. */
  numbersAsked(purpose: OtpPurpose, owner: string): Promise<string[]>;
  recentCounts(now: Date): Promise<RecentOtpCounts>;
  /** Drop everything held for the addresses and the number of an e2e run. */
  forget(addresses: RegExp, phone: string): Promise<number>;
}

export const HOUR_MS = 60 * 60 * 1000;
