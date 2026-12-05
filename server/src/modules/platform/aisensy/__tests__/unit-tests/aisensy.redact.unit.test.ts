/**
 * The one redaction every stored AiSensy body passes through: credentials out
 * at any depth, phone numbers masked in every shape AiSensy writes them, and a
 * body cut to the log's size limit with a note of how much was left out.
 */
import { LOG_BODY_LIMIT, maskDigits, REDACTED, redactForLog, redactValue } from '../../aisensy.redact';

describe('redactValue — credentials', () => {
  it('replaces every credential-named key, however it is spelled', () => {
    expect(
      redactValue({
        apiKey: 'k1',
        api_key: 'k2',
        Authorization: 'Bearer abc',
        'X-AiSensy-Project-API-Pwd': 'pwd',
        'x-webhook-secret': 's',
        access_token: 't',
        password: 'p',
        client_secret: 'c',
        cookie: 'sid=1',
        keep: 'visible',
      })
    ).toEqual({
      apiKey: REDACTED,
      api_key: REDACTED,
      Authorization: REDACTED,
      'X-AiSensy-Project-API-Pwd': REDACTED,
      'x-webhook-secret': REDACTED,
      access_token: REDACTED,
      password: REDACTED,
      client_secret: REDACTED,
      cookie: REDACTED,
      keep: 'visible',
    });
  });

  it('reaches credentials nested in objects and arrays, and replaces a whole object under a secret key', () => {
    expect(redactValue({ outer: { list: [{ token: 't', ok: true }], apiKey: { nested: 'x' } } })).toEqual({
      outer: { list: [{ token: REDACTED, ok: true }], apiKey: REDACTED },
    });
  });

  it('keeps token counts readable: they are figures, not credentials', () => {
    expect(redactValue({ prompt_tokens: 12, token_count: 3 })).toEqual({ prompt_tokens: 12, token_count: 3 });
  });
});

describe('redactValue — phone numbers', () => {
  it('masks a phone-like key to its last four digits whatever its format', () => {
    expect(
      redactValue({
        destination: '919876543210',
        phone: '+91 98765 43210',
        mobile_number: '98765-43210',
        userNumber: 919876543210,
        wa_id: '919812345678',
        from: '919800000000',
        to: '+14155550123',
      })
    ).toEqual({
      destination: '******3210',
      phone: '******3210',
      mobile_number: '******3210',
      userNumber: '******3210',
      wa_id: '******5678',
      from: '******0000',
      to: '******0123',
    });
  });

  it('reads an object under a phone-like key like any other value', () => {
    expect(redactValue({ sender: { name: 'Asha', phone: '919876543210', api_key: 'k' } })).toEqual({
      sender: { name: 'Asha', phone: '******3210', api_key: REDACTED },
    });
  });

  it('leaves an empty or absent phone field without digits rather than inventing a mask', () => {
    expect(redactValue({ phone: '', number: null })).toEqual({ phone: '', number: null });
  });

  it('masks a long digit run inside free text and leaves short numbers alone', () => {
    expect(redactValue({ text: 'call me on 9876543210 or +919812345678, pod 42 at 18:30' })).toEqual({
      text: 'call me on ******3210 or ******5678, pod 42 at 18:30',
    });
  });

  it('masks numbers inside arrays of strings', () => {
    expect(redactValue(['919876543210', 'ok'])).toEqual(['******3210', 'ok']);
  });
});

describe('redactValue — shapes', () => {
  it('passes scalars through and writes a date and a bigint as text', () => {
    expect(redactValue(null)).toBeNull();
    expect(redactValue(undefined)).toBeUndefined();
    expect(redactValue(7)).toBe(7);
    expect(redactValue(true)).toBe(true);
    expect(redactValue(BigInt(12))).toBe('12');
    expect(redactValue({ at: new Date('2026-12-05T10:00:00.000Z') })).toEqual({ at: '2026-12-05T10:00:00.000Z' });
  });

  it('stops at a depth no AiSensy payload reaches, so a cycle cannot loop forever', () => {
    const cycle: Record<string, unknown> = { name: 'loop' };
    cycle.self = cycle;
    const out = JSON.stringify(redactValue(cycle));
    expect(out).toContain('[nested]');
  });
});

describe('maskDigits', () => {
  it('masks 10 to 19 digit runs only, and never part of a longer run', () => {
    expect(maskDigits('123456789')).toBe('123456789');
    expect(maskDigits('1234567890')).toBe('******7890');
    expect(maskDigits('4111111111111111')).toBe('******1111');
    expect(maskDigits('12345678901234567890')).toBe('12345678901234567890');
  });
});

describe('redactForLog', () => {
  it('is empty for an absent body, and for a value JSON cannot write', () => {
    expect(redactForLog(undefined)).toBe('');
    expect(redactForLog(null)).toBe('');
    expect(redactForLog('')).toBe('');
    expect(redactForLog(() => 1)).toBe('');
  });

  it('stores an object as redacted JSON text', () => {
    expect(redactForLog({ apiKey: 'k', destination: '919876543210', campaignName: 'welcome' })).toBe(
      '{"apiKey":"[redacted]","destination":"******3210","campaignName":"welcome"}'
    );
  });

  it('reads a JSON text body as JSON, so its keys are redacted too', () => {
    expect(redactForLog('{"token":"t","messages":[{"id":"wamid.1"}]}')).toBe('{"token":"[redacted]","messages":[{"id":"wamid.1"}]}');
    expect(redactForLog('  [{"phone":"919876543210"}]')).toBe('[{"phone":"******3210"}]');
  });

  it('keeps a text body that is not JSON as text, numbers masked', () => {
    expect(redactForLog('<html>Bad gateway for 919876543210</html>')).toBe('<html>Bad gateway for ******3210</html>');
    expect(redactForLog('{not json 919876543210')).toBe('{not json ******3210');
  });

  it('cuts a body to the limit and says how much was left out', () => {
    const big = { rows: Array.from({ length: 2000 }, (_, i) => ({ name: `template_${i}` })) };
    const out = redactForLog(big);
    const full = JSON.stringify(big);
    expect(out.startsWith(full.slice(0, LOG_BODY_LIMIT))).toBe(true);
    expect(out.endsWith(`… [cut ${full.length - LOG_BODY_LIMIT} chars]`)).toBe(true);
  });

  it('keeps a body exactly at the limit whole, and honours a smaller limit', () => {
    expect(redactForLog('abcde', 5)).toBe('abcde');
    expect(redactForLog('abcdef', 5)).toBe('abcde… [cut 1 chars]');
  });
});
