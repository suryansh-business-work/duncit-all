/**
 * Sharing the Real-Time Dashboard — the link dialog and the password screen.
 * The server checks the same limits, so every bound is asserted at its edge.
 * Every assertion is on a KEY, never a sentence.
 */
import { describe, expect, it } from 'vitest';

import {
  LIVE_LINK_EXPIRY_DAYS,
  LIVE_LINK_EXPIRY_MAX,
  LIVE_LINK_EXPIRY_MIN,
  LIVE_LINK_LABEL_MAX,
  LIVE_LINK_PASSWORD_MAX,
  LIVE_LINK_PASSWORD_MIN,
  liveLinkDefaults,
  liveLinkUnlockDefaults,
  makeLiveLinkSchema,
  makeLiveLinkUnlockSchema,
  type LiveLinkValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = makeLiveLinkSchema(t);
const unlock = makeLiveLinkUnlockSchema(t);

const valid: LiveLinkValues = { ...liveLinkDefaults, label: 'Office TV' };
const issuesFor = (values: Partial<LiveLinkValues>) => {
  const result = schema.safeParse({ ...valid, ...values });
  return result.success ? [] : result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
};

describe('makeLiveLinkSchema', () => {
  it('starts as a signed-in link for 30 days that waits for a label', () => {
    expect(liveLinkDefaults).toMatchObject({ access: 'SIGNED_IN', expires_in_days: 30 });
    expect(issuesFor({ label: '' })).toEqual([{ path: 'label', message: 'admin.liveUsers.share.validation.labelRequired' }]);
  });

  it('trims the label, refuses one of spaces only and bounds its length', () => {
    expect(schema.parse({ ...valid, label: '  Office TV  ' }).label).toBe('Office TV');
    expect(issuesFor({ label: '   ' })).toEqual([{ path: 'label', message: 'admin.liveUsers.share.validation.labelRequired' }]);
    expect(issuesFor({ label: 'x'.repeat(LIVE_LINK_LABEL_MAX) })).toEqual([]);
    expect(issuesFor({ label: 'x'.repeat(LIVE_LINK_LABEL_MAX + 1) })).toEqual([
      { path: 'label', message: `admin.liveUsers.share.validation.labelTooLong:{"max":${LIVE_LINK_LABEL_MAX}}` },
    ]);
  });

  it('accepts every expiry the dialog offers and refuses anything outside 1 to 90 whole days', () => {
    for (const days of LIVE_LINK_EXPIRY_DAYS) expect(issuesFor({ expires_in_days: days })).toEqual([]);
    const expiry = [{ path: 'expires_in_days', message: 'admin.liveUsers.share.validation.expiry' }];
    expect(issuesFor({ expires_in_days: LIVE_LINK_EXPIRY_MIN - 1 })).toEqual(expiry);
    expect(issuesFor({ expires_in_days: LIVE_LINK_EXPIRY_MAX + 1 })).toEqual(expiry);
    expect(issuesFor({ expires_in_days: 2.5 }).map((issue) => issue.path)).toEqual(['expires_in_days']);
  });

  it('refuses an access the server does not know', () => {
    expect(issuesFor({ access: 'EVERYONE' as LiveLinkValues['access'] }).map((issue) => issue.path)).toEqual(['access']);
  });

  it('ignores the password fields unless the link needs a password', () => {
    expect(issuesFor({ access: 'PUBLIC', password: 'x', confirm_password: 'y' })).toEqual([]);
    expect(issuesFor({ access: 'SIGNED_IN', password: 'x', confirm_password: 'y' })).toEqual([]);
  });

  it('asks a password link for a password of 8 to 100 characters, typed twice the same', () => {
    const at = (password: string, confirm_password = password) => issuesFor({ access: 'PASSWORD', password, confirm_password });
    expect(at('x'.repeat(LIVE_LINK_PASSWORD_MIN))).toEqual([]);
    expect(at('x'.repeat(LIVE_LINK_PASSWORD_MAX))).toEqual([]);
    expect(at('x'.repeat(LIVE_LINK_PASSWORD_MIN - 1))).toEqual([
      { path: 'password', message: `admin.liveUsers.share.validation.passwordMin:{"min":${LIVE_LINK_PASSWORD_MIN}}` },
    ]);
    expect(at('x'.repeat(LIVE_LINK_PASSWORD_MAX + 1))).toEqual([
      { path: 'password', message: `admin.liveUsers.share.validation.passwordTooLong:{"max":${LIVE_LINK_PASSWORD_MAX}}` },
    ]);
    expect(at('correct horse', 'correct horsf')).toEqual([{ path: 'confirm_password', message: 'admin.liveUsers.share.validation.passwordsMismatch' }]);
  });

  it('reports a short password and a mismatch together', () => {
    expect(issuesFor({ access: 'PASSWORD', password: 'short', confirm_password: '' }).map((issue) => issue.path)).toEqual([
      'password',
      'confirm_password',
    ]);
  });
});

describe('makeLiveLinkUnlockSchema', () => {
  const messagesFor = (password: string) => {
    const result = unlock.safeParse({ password });
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  it('starts empty and asks for the password', () => {
    expect(liveLinkUnlockDefaults).toEqual({ password: '' });
    expect(messagesFor(liveLinkUnlockDefaults.password)).toEqual(['admin.liveUsers.unlock.validation.passwordRequired']);
  });

  it('takes any password up to the longest a link can have, and refuses a longer one', () => {
    expect(messagesFor('a')).toEqual([]);
    expect(messagesFor('x'.repeat(LIVE_LINK_PASSWORD_MAX))).toEqual([]);
    expect(messagesFor('x'.repeat(LIVE_LINK_PASSWORD_MAX + 1))).toEqual([
      `admin.liveUsers.share.validation.passwordTooLong:{"max":${LIVE_LINK_PASSWORD_MAX}}`,
    ]);
  });
});
