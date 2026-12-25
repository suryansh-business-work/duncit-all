/**
 * A failure the API server is allowed to see: a stable code and a sentence with
 * no page content, no address and no secret in it. Anything else that throws
 * inside the worker is answered as INTERNAL and only logged here.
 */
export interface FieldError {
  path: string;
  message: string;
}

export class WorkerError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields: readonly FieldError[];

  constructor(code: string, message: string, status = 400, fields: readonly FieldError[] = []) {
    super(message);
    this.name = 'WorkerError';
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export const notFound = (what: string): WorkerError => new WorkerError('NOT_FOUND', `${what} not found`, 404);
export const conflict = (code: string, message: string): WorkerError => new WorkerError(code, message, 409);

/** Why a session ended without doing its job. */
export type FailureCode =
  | 'INVALID_LINK'
  | 'LOGIN_EXPIRED'
  | 'NOT_ALLOWED'
  | 'DENIED'
  | 'ADMISSION_TIMEOUT'
  | 'MEETING_ENDED'
  | 'VERIFICATION_REQUIRED'
  | 'BROWSER_CRASHED'
  | 'CAPTURE_FAILED'
  | 'INTERNAL';

/** Plain sentences a person can read in the portal. */
export const FAILURE_MESSAGES: Readonly<Record<FailureCode, string>> = {
  INVALID_LINK: 'The meeting link is not a valid Google Meet code',
  LOGIN_EXPIRED: 'The notetaker’s Google sign-in has expired. Tech has to sign it in again',
  NOT_ALLOWED: 'The meeting does not let the notetaker’s Google account in. Invite it to the meeting, or ask the host to allow it',
  DENIED: 'The host did not let the notetaker into the call',
  ADMISSION_TIMEOUT: 'Nobody let the notetaker into the call in time',
  MEETING_ENDED: 'The meeting ended before the notetaker was let in',
  VERIFICATION_REQUIRED: 'Google asked for a human verification, which the notetaker never attempts',
  BROWSER_CRASHED: 'The browser stopped and could not rejoin the call',
  CAPTURE_FAILED: 'The audio recording stopped unexpectedly',
  INTERNAL: 'The notetaker failed unexpectedly',
};

/** A session's failure, with the code the API server keys on. */
export class MeetFailure extends Error {
  readonly code: FailureCode;

  constructor(code: FailureCode, message: string = FAILURE_MESSAGES[code]) {
    super(message);
    this.name = 'MeetFailure';
    this.code = code;
  }
}
