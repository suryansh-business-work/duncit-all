import { LIST_MAX, LONG_STRING, auditSummary, redact } from '../../openwa.redact';

/** What may leave the server from a gateway answer, and what the audit log keeps of an input. */
describe('redact — credentials', () => {
  it('replaces every secret-looking value and says so once', () => {
    const { value, notes } = redact({
      secret: 's',
      password: 'p',
      verifyToken: 't',
      api_key: 'k',
      apiKey: 'k2',
      Authorization: 'Bearer x',
      cookie: 'c',
      proxyUrl: 'http://u:p@proxy',
      privateKey: 'pk',
      credentials: { user: 'u' },
      name: 'Kept',
    });
    expect(value).toEqual({
      secret: '[redacted]',
      password: '[redacted]',
      verifyToken: '[redacted]',
      api_key: '[redacted]',
      apiKey: '[redacted]',
      Authorization: '[redacted]',
      cookie: '[redacted]',
      proxyUrl: '[redacted]',
      privateKey: '[redacted]',
      credentials: '[redacted]',
      name: 'Kept',
    });
    expect(notes).toEqual(['Credentials in the answer were redacted.']);
  });

  it('leaves an empty secret as it is, with nothing to report', () => {
    expect(redact({ secret: '', token: null, password: undefined })).toEqual({ value: { secret: '', token: null, password: undefined }, notes: [] });
  });

  it('keeps keys that only describe a secret, and scrubs inside them', () => {
    expect(redact({ tokenCount: 3, hasSecret: true, hasApiKey: false, secretSet: true, proxyType: 'socks', proxyEnabled: false }).value).toEqual({
      tokenCount: 3,
      hasSecret: true,
      hasApiKey: false,
      secretSet: true,
      proxyType: 'socks',
      proxyEnabled: false,
    });
  });
});

describe('redact — size', () => {
  it('keeps a string up to the limit and turns a longer one into a marker with its length', () => {
    const atLimit = 'a'.repeat(LONG_STRING);
    const { value, notes } = redact({ ok: atLimit, media: 'b'.repeat(LONG_STRING + 1) });
    expect(value).toEqual({ ok: atLimit, media: { omitted: true, characters: LONG_STRING + 1 } });
    expect(notes).toEqual(['Inline media or long text was left out; open it in the Tech portal or the CRM.']);
  });

  it('cuts a list past the maximum and reports the cut; a list at the maximum is whole', () => {
    expect(redact(Array.from({ length: LIST_MAX }, (_v, i) => i))).toEqual({ value: Array.from({ length: LIST_MAX }, (_v, i) => i), notes: [] });
    const { value, notes } = redact(Array.from({ length: LIST_MAX + 50 }, (_v, i) => i));
    expect(value).toHaveLength(LIST_MAX);
    expect(notes).toEqual([`A list of ${LIST_MAX + 50} was cut to ${LIST_MAX}; page for the rest.`]);
  });

  it('leaves out what is nested twelve levels deep or more', () => {
    let deep: Record<string, unknown> = { leaf: 1 };
    for (let level = 0; level < 12; level += 1) deep = { next: deep };
    const { value, notes } = redact(deep);
    let at = value as Record<string, unknown>;
    for (let level = 0; level < 12; level += 1) at = at.next as Record<string, unknown>;
    expect(at).toEqual({ omitted: true });
    expect(notes).toEqual(['A deeply nested part of the answer was left out.']);
  });

  it('passes scalars through untouched', () => {
    expect([null, undefined, 0, false, 'x'].map((v) => redact(v).value)).toEqual([null, undefined, 0, false, 'x']);
  });
});

describe('auditSummary', () => {
  it('is the input as JSON, credentials out', () => {
    expect(auditSummary({ chatId: '919811112222@c.us', token: 'abc' })).toBe('{"chatId":"919811112222@c.us","token":"[redacted]"}');
  });

  it('is never longer than a thousand characters', () => {
    expect(auditSummary({ text: 'x'.repeat(3_000) })).toHaveLength(1_000);
  });
});
