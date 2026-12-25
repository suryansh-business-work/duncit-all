import type { FailureCode } from '../errors.ts';
import type { PageSnapshot } from './driver.ts';

/**
 * Where a Google Meet tab is, from what it shows. Pure: every decision the
 * session takes about the page is made here, on text and landmarks only.
 */
export type PageState =
  | { kind: 'IN_MEETING'; participants: number | null }
  | { kind: 'WAITING' }
  | { kind: 'PRE_JOIN' }
  | { kind: 'LOADING' }
  | { kind: 'ENDED' }
  | { kind: 'FAILED'; code: FailureCode };

/** Meet writes both ' and ’. */
const Q = "['’]";

/** Google asking to prove who is there. Never answered, never worked around. */
export const VERIFICATION: readonly RegExp[] = [
  /unusual traffic/i,
  new RegExp(`verify (that )?you${Q}?re (a )?human`, 'i'),
  new RegExp(`verify it${Q}?s you`, 'i'),
  /not a robot/i,
  /captcha/i,
];
const INVALID_LINK: readonly RegExp[] = [/check your meeting code/i, /invalid video call name/i, /meeting code (is )?(invalid|not valid)/i];
const SIGN_IN: readonly RegExp[] = [/sign in to join/i];
/** Meet says this both to a guest it turns away and to a signed-in account that has no access. */
const REFUSED: readonly RegExp[] = [new RegExp(`you can${Q}?t join this video call`, 'i')];
const DENIED: readonly RegExp[] = [/denied your request/i, new RegExp(`you can${Q}?t join this call`, 'i'), /request to join was (denied|declined)/i];

const ENDED: readonly RegExp[] = [
  new RegExp(`you${Q}?ve been removed`, 'i'),
  /\bcall (has )?ended/i,
  /meeting has ended/i,
  /you left the meeting/i,
  /return to home screen/i,
];

const WAITING: readonly RegExp[] = [
  /asking to be let in/i,
  new RegExp(`you${Q}?ll join the call when someone lets you in`, 'i'),
  /waiting for (the host|someone) to let you in/i,
];

const matches = (text: string, patterns: readonly RegExp[]): boolean => patterns.some((pattern) => pattern.test(text));

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** Why this screen is a dead end, or null. Checked in this order. */
function failureOf({ text, url, nameInput }: PageSnapshot): FailureCode | null {
  if (matches(text, VERIFICATION)) return 'VERIFICATION_REQUIRED';
  if (matches(text, INVALID_LINK)) return 'INVALID_LINK';
  if (hostOf(url) === 'accounts.google.com' || matches(text, SIGN_IN)) return 'LOGIN_EXPIRED';
  // A guest's name field or a "Sign in" offer means the profile is signed out.
  if (matches(text, REFUSED)) return nameInput || /\bsign in\b/i.test(text) ? 'LOGIN_EXPIRED' : 'NOT_ALLOWED';
  return matches(text, DENIED) ? 'DENIED' : null;
}

/** The people button counts everyone, the notetaker too; unknown is null. */
export function participantsFrom(label: string | null): number | null {
  const found = /\d+/.exec(label ?? '');
  return found ? Math.max(0, Number(found[0]) - 1) : null;
}

export function classifyPage(snapshot: PageSnapshot): PageState {
  // In the call, the text includes the chat, which anyone can type anything into: only landmarks count.
  if (snapshot.leaveButton) {
    const fromTiles = snapshot.tiles > 0 ? snapshot.tiles - 1 : null;
    return { kind: 'IN_MEETING', participants: participantsFrom(snapshot.peopleLabel) ?? fromTiles };
  }
  const failure = failureOf(snapshot);
  if (failure) return { kind: 'FAILED', code: failure };
  if (matches(snapshot.text, ENDED)) return { kind: 'ENDED' };
  if (matches(snapshot.text, WAITING)) return { kind: 'WAITING' };
  if (snapshot.nameInput || snapshot.joinButton) return { kind: 'PRE_JOIN' };
  return { kind: 'LOADING' };
}
