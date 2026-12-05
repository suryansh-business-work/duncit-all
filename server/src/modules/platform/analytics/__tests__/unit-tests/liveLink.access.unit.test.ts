import jwt from 'jsonwebtoken';
import {
  ATTEMPT_WINDOW_MS,
  MAX_ATTEMPTS,
  PASS_MAX_MS,
  assertAttemptsLeft,
  clearAttempts,
  issuePass,
  passOpens,
  recordWrongAttempt,
} from '../../liveUsers/liveLink.access';

/** Passes for PASSWORD share links, and the wrong-password limit. */

const NOW = new Date('2026-12-05T08:00:00.000Z');
const FAR = new Date('2027-03-01T00:00:00.000Z');

describe('passes', () => {
  it('opens the link and password version it was issued for, and nothing else', () => {
    const { pass } = issuePass('link-a', 1, FAR);
    expect(passOpens(pass, 'link-a', 1)).toBe(true);
    expect(passOpens(pass, 'link-b', 1)).toBe(false);
    expect(passOpens(pass, 'link-a', 2)).toBe(false);
  });

  it('lasts a week at most, and never past the link’s own expiry', () => {
    expect(issuePass('link-a', 1, FAR, NOW).expires_at.getTime()).toBe(NOW.getTime() + PASS_MAX_MS);
    const soon = new Date(NOW.getTime() + 3_600_000);
    expect(issuePass('link-a', 1, soon, NOW).expires_at).toEqual(soon);
  });

  it('refuses an expired pass, a missing one, a forged one, and a session token', () => {
    const expired = jwt.sign({ l: 'link-a', v: 1, p: 'live-dashboard-link' }, `${process.env.JWT_SECRET || 'dev-secret'}:live-dashboard-link`, { expiresIn: -10 });
    expect(passOpens(expired, 'link-a', 1)).toBe(false);
    expect(passOpens(null, 'link-a', 1)).toBe(false);
    expect(passOpens('not.a.jwt', 'link-a', 1)).toBe(false);
    const forged = jwt.sign({ l: 'link-a', v: 1, p: 'live-dashboard-link' }, 'someone-elses-key');
    expect(passOpens(forged, 'link-a', 1)).toBe(false);
    // A console session is signed with the bare JWT secret: it is not a pass.
    const session = jwt.sign({ l: 'link-a', v: 1, p: 'live-dashboard-link' }, process.env.JWT_SECRET || 'dev-secret');
    expect(passOpens(session, 'link-a', 1)).toBe(false);
  });
});

describe('wrong-password limit', () => {
  const start = 1_000_000;

  it('allows MAX_ATTEMPTS wrong guesses per link and address, then refuses', () => {
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
      expect(() => assertAttemptsLeft('l1', 'ip', start)).not.toThrow();
      recordWrongAttempt('l1', 'ip', start);
    }
    expect(() => assertAttemptsLeft('l1', 'ip', start)).toThrow(expect.objectContaining({ extensions: { code: 'TOO_MANY_ATTEMPTS' } }));
    expect(() => assertAttemptsLeft('l1', 'other-ip', start)).not.toThrow();
    expect(() => assertAttemptsLeft('l2', 'ip', start)).not.toThrow();
  });

  it('forgets the guesses once the window has passed', () => {
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) recordWrongAttempt('l3', 'ip', start);
    expect(() => assertAttemptsLeft('l3', 'ip', start + ATTEMPT_WINDOW_MS)).not.toThrow();
    recordWrongAttempt('l3', 'ip', start + ATTEMPT_WINDOW_MS);
    expect(() => assertAttemptsLeft('l3', 'ip', start + ATTEMPT_WINDOW_MS)).not.toThrow();
  });

  it('starts again after the right password', () => {
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) recordWrongAttempt('l4', 'ip', start);
    clearAttempts('l4', 'ip');
    expect(() => assertAttemptsLeft('l4', 'ip', start)).not.toThrow();
  });
});
