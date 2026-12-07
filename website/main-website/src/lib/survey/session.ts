import type { SurveyAnswers, SurveySession } from './api';

/**
 * What the page remembers for the length of a tab: that the link was opened
 * (one view a visit, however often it is reloaded), the response it started
 * and the answers given so far, so a reload carries on where it stopped
 * instead of starting a second response.
 *
 * Session storage, not local: a shared computer must not hand the next person
 * somebody else's half-filled survey. Storage that refuses (private mode, a
 * full quota) only costs the resume, never the survey.
 */

/** The slice of Web Storage the page uses, so a test can hand in its own. */
export type SurveyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Where the page is, so a reload lands on the same screen. */
export interface SurveyResume {
  session: SurveySession | null;
  answers: SurveyAnswers;
  step: number;
  /** Set once the answers are submitted: what is left is the code (AUTH) or the thanks. */
  submitted: { email: string | null; needsCode: boolean } | null;
}

const key = (code: string, part: string): string => `duncit.survey.${code}.${part}`;

/** Nothing remembered; a new object each time, since the page fills its answers in. */
const empty = (): SurveyResume => ({ session: null, answers: {}, step: 0, submitted: null });

function read(store: SurveyStore, name: string): string | null {
  try {
    return store.getItem(name);
  } catch {
    return null;
  }
}

function write(store: SurveyStore, name: string, value: string): void {
  try {
    store.setItem(name, value);
  } catch {
    // A full or refused store only loses the resume.
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function isSession(value: unknown): value is SurveySession {
  return isRecord(value) && typeof value.response_id === 'string' && typeof value.token === 'string' && value.response_id !== '' && value.token !== '';
}

function submittedFrom(value: unknown): SurveyResume['submitted'] {
  if (!isRecord(value) || typeof value.needsCode !== 'boolean') return null;
  return { email: typeof value.email === 'string' ? value.email : null, needsCode: value.needsCode };
}

/** True the first time a tab opens this survey; every later call says it was seen. */
export function firstView(store: SurveyStore, code: string): boolean {
  if (read(store, key(code, 'viewed'))) return false;
  write(store, key(code, 'viewed'), '1');
  return true;
}

/** What the tab remembers of this survey; nothing when it holds nothing readable. */
export function loadResume(store: SurveyStore, code: string): SurveyResume {
  const raw = read(store, key(code, 'resume'));
  if (!raw) return empty();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return empty();
    return {
      session: isSession(parsed.session) ? { response_id: parsed.session.response_id, token: parsed.session.token } : null,
      answers: isRecord(parsed.answers) ? (parsed.answers as SurveyAnswers) : {},
      step: typeof parsed.step === 'number' && Number.isInteger(parsed.step) && parsed.step >= 0 ? parsed.step : 0,
      submitted: submittedFrom(parsed.submitted),
    };
  } catch {
    return empty();
  }
}

export function saveResume(store: SurveyStore, code: string, resume: SurveyResume): void {
  write(store, key(code, 'resume'), JSON.stringify(resume));
}

/** Forget the response: it is finished, so a reload starts on the welcome again. */
export function clearResume(store: SurveyStore, code: string): void {
  try {
    store.removeItem(key(code, 'resume'));
  } catch {
    // Nothing to forget in a store that refuses.
  }
}
