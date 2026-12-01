/** The unsubscribe link: who it is for, which message it was in, and that nobody else's can be forged. */
import {
  encodeMailPreferenceEmail,
  mailPreferenceToken,
  mailPreferenceUrl,
  verifyMailPreferenceToken,
} from '../../mailPreference.token';

const EMAIL = 'asha@x.in';
const APP = 'https://mweb.duncit.com';

describe('mailPreferenceUrl', () => {
  it('is one click for a known address, and the link proves who it is for', () => {
    const url = new URL(mailPreferenceUrl(APP, ' Asha@X.in '));
    expect(`${url.origin}${url.pathname}`).toBe(`${APP}/unsubscribe`);
    expect([...url.searchParams.keys()]).toEqual(['e', 't']);
    expect(verifyMailPreferenceToken(url.searchParams.get('e') ?? '', url.searchParams.get('t') ?? '')).toBe(EMAIL);
  });

  it('names the message it is in beside the address', () => {
    const url = new URL(mailPreferenceUrl(APP, EMAIL, 'template:welcome'));
    expect(url.searchParams.get('r')).toBe('template:welcome');
    expect(verifyMailPreferenceToken(url.searchParams.get('e') ?? '', url.searchParams.get('t') ?? '')).toBe(EMAIL);
  });

  it('carries only the message when the address is not known — a campaign body', () => {
    const url = new URL(mailPreferenceUrl(APP, undefined, 'campaign:diwali'));
    expect([...url.searchParams.entries()]).toEqual([['r', 'campaign:diwali']]);
    expect([...new URL(mailPreferenceUrl(APP, '   ', 'campaign:diwali')).searchParams.keys()]).toEqual(['r']);
  });

  it('is the bare screen with neither, whatever trailing slashes the app address has', () => {
    expect(mailPreferenceUrl(APP)).toBe(`${APP}/unsubscribe`);
    expect(mailPreferenceUrl(`${APP}//`, '', '')).toBe(`${APP}/unsubscribe`);
  });

  it('drops a ref that is not a campaign or a template, and keeps the link working', () => {
    const url = new URL(mailPreferenceUrl(APP, EMAIL, 'https://evil.example'));
    expect(url.searchParams.has('r')).toBe(false);
    expect(verifyMailPreferenceToken(url.searchParams.get('e') ?? '', url.searchParams.get('t') ?? '')).toBe(EMAIL);
  });

  it('cannot smuggle another parameter in through the ref', () => {
    expect(mailPreferenceUrl(APP, undefined, 'campaign:a&e=x')).toBe(`${APP}/unsubscribe`);
  });
});

describe('verifyMailPreferenceToken', () => {
  const encoded = encodeMailPreferenceEmail(EMAIL);

  it('answers the address of a link we signed, whatever its case was', () => {
    expect(verifyMailPreferenceToken(encodeMailPreferenceEmail('ASHA@x.in'), mailPreferenceToken(EMAIL))).toBe(EMAIL);
  });

  it.each([
    ['no signature', encoded, ''],
    ['no address', '', mailPreferenceToken(EMAIL)],
    ['a signature for somebody else', encoded, mailPreferenceToken('ravi@x.in')],
    ['a signature of another length', encoded, `${mailPreferenceToken(EMAIL)}x`],
  ])('refuses %s', (_name, e, t) => {
    expect(verifyMailPreferenceToken(e, t)).toBeNull();
  });

  it('does not sign the ref: the same signature stands whichever message the link was in', () => {
    const plain = new URL(mailPreferenceUrl(APP, EMAIL)).searchParams.get('t');
    const campaign = new URL(mailPreferenceUrl(APP, EMAIL, 'campaign:diwali')).searchParams.get('t');
    expect(campaign).toBe(plain);
  });
});
