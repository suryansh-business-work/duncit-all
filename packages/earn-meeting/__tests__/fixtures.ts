import { vi } from 'vitest';
import { CAPTCHA_FALLBACK_COPY } from '@duncit/captcha';
import { EARN_ROLES_BUNDLE, OTP_TIMER_BUNDLE } from '@duncit/i18n';
import { bookingCopy } from '../src/copy';
import type { ProofTimer } from '../src/react/useProofTimer';
import type { ActiveSurvey, MeetingSlot, SignupPolicy } from '../src/operations';

/** The shipped English, looked up the way the page's translator would; a missing key throws. */
export const english = (key: string): string => {
  let node: unknown = { ...EARN_ROLES_BUNDLE, ...OTP_TIMER_BUNDLE };
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') throw new Error(`No shipped copy for ${key}`);
  return node;
};

export const copy = bookingCopy(english);
/** A code step's clocks, standing still: nothing to wait for unless the test says so. */
export const proofTimer = (over: Partial<ProofTimer> = {}): ProofTimer => ({
  expiryText: '',
  waiting: false,
  resendText: (idle) => idle,
  sent: () => undefined,
  refused: () => false,
  ...over,
});
export const captchaCopy = CAPTCHA_FALLBACK_COPY;
export const URL = 'https://api.test/graphql';

type Body = { data?: unknown; errors?: { message?: string; extensions?: { code?: string; field?: string; retry_after_seconds?: number } }[] };
type Handler = (variables: Record<string, unknown>) => Body | Promise<Body>;

export const ok = (data: unknown): Body => ({ data });
/** "Too soon": a code went out moments ago, and this long is left before another may. */
export const tooSoon = (seconds: number): Body => ({
  errors: [{ message: 'Please wait', extensions: { code: 'TOO_MANY_REQUESTS', retry_after_seconds: seconds } }],
});
export const refused = (message: string, code?: string, field?: string): Body => ({ errors: [{ message, extensions: code ? { code, ...(field ? { field } : {}) } : {} }] });

/**
 * Answers the island's POSTs by operation name, the way the API would, and
 * records each call. An operation with no handler is recorded as unexpected
 * (and answered with an error), so a test can assert nothing else was sent.
 */
export function mockApi(handlers: Record<string, Handler>) {
  const calls: { op: string; variables: Record<string, unknown> }[] = [];
  const unexpected: string[] = [];
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const { query, variables = {} } = JSON.parse(String(init.body)) as { query: string; variables?: Record<string, unknown> };
    const op = query.trim().split(' ')[1].split('(')[0];
    calls.push({ op, variables });
    const handler = handlers[op];
    if (!handler) unexpected.push(op);
    const body = handler ? await handler(variables) : refused(`No handler for ${op}`);
    return Response.json(body);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, unexpected, fetchMock, ops: () => calls.map((call) => call.op) };
}

/** The Details step's live check, answering that the email and number are free to book with. */
export const CONTACT_FREE = { EarnRoleContactCheck: () => ok({ earnMeetingContactCheck: { email_block: null, phone_block: null } }) };

export const CAPTCHA = { CaptchaChallenge: () => ok({ captchaChallenge: { token: 'cap-1', image: 'data:image/png;base64,AAA', expires_in: 300 } }) };

export const SUPERS = [
  { id: 's2', name: 'Sports', is_active: true, sort_order: 2 },
  { id: 's1', name: 'Arts', is_active: true, sort_order: 1 },
  { id: 'sx', name: 'Retired', is_active: false, sort_order: 0 },
];
export const CATS = [{ id: 'c1', name: 'Pottery', is_active: true, sort_order: null }];
export const SUBS = [{ id: 'u1', name: 'Wheel throwing', is_active: null, sort_order: null }];

export const SURVEY: ActiveSurvey = {
  id: 'sv1',
  title: 'Host survey',
  questions: [
    { qid: 'sec1', type: 'SECTION', label: 'Your experience', help: 'Tell us a little', required: false, multi: false, options: [] },
    { qid: 'q1', type: 'MCQ', label: 'Have you hosted before?', help: 'Any group counts', required: true, multi: false, options: ['Yes', 'No'] },
    { qid: 'q2', type: 'MCQ', label: 'Which days suit you?', help: null, required: true, multi: true, options: ['Sat', 'Sun'] },
    { qid: 'sec2', type: 'SECTION', label: 'About you', help: null, required: false, multi: false, options: [] },
    { qid: 'q3', type: 'TEXT', label: 'Instagram handle', help: null, required: false, multi: false, options: [] },
    { qid: 'q4', type: 'TEXTAREA', label: 'Your idea', help: 'One or two lines', required: true, multi: false, options: [] },
  ],
};

export const SLOTS: MeetingSlot[] = [
  { start_at: '2030-01-07T06:00:00.000Z', end_at: '2030-01-07T06:30:00.000Z', available: true },
  { start_at: '2030-01-07T06:30:00.000Z', end_at: '2030-01-07T07:00:00.000Z', available: false },
  { start_at: '2030-01-08T09:00:00.000Z', end_at: '2030-01-08T09:30:00.000Z', available: true },
  { start_at: '2030-01-09T09:00:00.000Z', end_at: '2030-01-09T09:30:00.000Z', available: false },
];

export const POLICIES: SignupPolicy[] = [
  { id: 'p1', slug: 'terms', title: 'Terms of Service', content: '<h2>Using Duncit</h2><p>Be kind to every member.</p>' },
  { id: 'p2', slug: 'privacy', title: 'Privacy Policy', content: '<p>We keep your data safe.</p>' },
];

export const DETAILS = {
  name: 'Asha Rao',
  email: 'asha@example.com',
  phone_extension: '+91',
  phone_number: '9876543210',
  notes: '',
  create_account: false,
  age_confirmed: false,
  accepted_policy_ids: [] as string[],
};

/** A promise the test settles by hand, to hold a request in flight. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
