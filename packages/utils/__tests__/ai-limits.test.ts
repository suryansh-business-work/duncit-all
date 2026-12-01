/**
 * AI usage limits as every app reads them: the refusal in a response, an error
 * or a bare code; the figures; and the sentences built from a person's usage.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  AI_LIMIT_ERROR_CODE,
  AI_PERIOD_KEYS,
  AI_REQUEST_STATUS_KEYS,
  AI_STATE_KEYS,
  AI_STATE_TONES,
  AI_USAGE_PATH,
  aiLimitCopyKeys,
  aiLimitFromCode,
  aiLimitInError,
  aiLimitInResponse,
  aiLimitObserver,
  aiLimitUsd,
  aiNoticeFacts,
  aiPercent,
  aiSwitchedOffNotice,
  aiRequestAmounts,
  aiTokens,
  aiTopLines,
  aiUsageFacts,
  aiUsageHeadline,
  aiUsageLineText,
  aiUsageMessageKey,
  aiUsd,
  aiUsdLeft,
  listenForAiLimit,
  raiseAiLimit,
  type AiLimitNotice,
  type AiUsageRequest,
  type MyAiUsageView,
} from '../src';

const t = (key: string, options?: { vars?: Record<string, string | number>; count?: number }) => {
  const count = options?.count === undefined ? '' : `#${options.count}`;
  return options?.vars ? `${key}${count} ${JSON.stringify(options.vars)}` : `${key}${count}`;
};
const at = (iso: string) => `at ${iso}`;

const refusal = { scope: 'USER', key: 'u1', reason: 'USD', limit_usd: 5, limit_tokens: null, used_usd: 5.01, used_tokens: 900, resets_at: '2027-01-01T00:00:00Z', message: 'Used up.' };
const notice: AiLimitNotice = { scope: 'USER', reason: 'USD', limit_usd: 5, limit_tokens: null, used_usd: 5.01, used_tokens: 900, resets_at: '2027-01-01T00:00:00Z', message: 'Used up.' };
const unknown: AiLimitNotice = { scope: 'USER', reason: 'USD', limit_usd: null, limit_tokens: null, used_usd: 0, used_tokens: 0, resets_at: '', message: '' };

it('says AI is switched off in the dialog’s own words for it', () => {
  expect(aiSwitchedOffNotice()).toEqual({ ...unknown, reason: 'BLOCKED' });
  expect(aiLimitCopyKeys(aiSwitchedOffNotice()).title).toBe('aiLimits.dialog.blockedTitle');
});

const usage = (over: Partial<MyAiUsageView> = {}): MyAiUsageView => ({
  enabled: true,
  period: 'MONTH',
  resets_at: '2027-01-01T00:00:00Z',
  limit_usd: 5,
  limit_tokens: null,
  bonus_usd: 0,
  used_usd: 1.2,
  used_tokens: 1200,
  calls: 4,
  percent: 24,
  state: 'OK',
  can_use: true,
  stopped_by: null,
  stopped_name: '',
  by_feature: [],
  by_app: [],
  by_device: [],
  subscription_calls: 0,
  pending_request: null,
  requests: [],
  ...over,
});

describe('finding the refusal', () => {
  it('reads it off the response, whatever the feature did about it', () => {
    expect(aiLimitInResponse({ data: { a: 1 }, extensions: { ai_limit: refusal } })).toEqual(notice);
  });

  it('reads it off an error that failed under a code of its own', () => {
    expect(aiLimitInResponse({ errors: [null, { extensions: null }, { extensions: { code: 'AI_UPSTREAM_ERROR', ai_limit: refusal } }] })).toEqual(notice);
  });

  it('knows the bare code from a server that sent no figures', () => {
    expect(aiLimitInResponse({ errors: [{ message: 'Used up.', extensions: { code: AI_LIMIT_ERROR_CODE } }] })).toEqual({ ...unknown, message: 'Used up.' });
  });

  it('finds nothing in a response that met no limit', () => {
    for (const response of [null, 'text', {}, { extensions: { other: 1 } }, { errors: 'no' }, { errors: [{ extensions: { code: 'FORBIDDEN' } }] }]) {
      expect(aiLimitInResponse(response)).toBeNull();
    }
  });

  it('puts an odd value back to a safe one rather than showing it', () => {
    expect(aiLimitInResponse({ extensions: { ai_limit: { scope: 'TEAM', reason: 'WHY', limit_usd: 'five', limit_tokens: 10, used_usd: Number.NaN, resets_at: 4, message: null } } })).toEqual({ ...unknown, limit_tokens: 10 });
  });

  it('reads Apollo’s errors, graphql-request’s and an app’s own ApiError', () => {
    expect(aiLimitInError({ errors: [{ extensions: { ai_limit: refusal } }] })).toEqual(notice);
    expect(aiLimitInError({ graphQLErrors: [{ extensions: { ai_limit: refusal } }] })).toEqual(notice);
    expect(aiLimitInError({ response: { errors: [{ extensions: { ai_limit: refusal } }] } })).toEqual(notice);
    expect(aiLimitInError({ message: 'Used up.', extensions: { code: AI_LIMIT_ERROR_CODE } })).toEqual({ ...unknown, message: 'Used up.' });
    expect(aiLimitInError(new Error('network'))).toBeNull();
    expect(aiLimitInError('text')).toBeNull();
  });

  it('reads the code a stream or a REST route reports', () => {
    expect(aiLimitFromCode('LIMIT_REACHED')).toEqual(unknown);
    expect(aiLimitFromCode('AI_LIMIT_REACHED', 'Used up.')).toEqual({ ...unknown, message: 'Used up.' });
    expect(aiLimitFromCode('UPSTREAM')).toBeNull();
    expect(aiLimitFromCode(undefined)).toBeNull();
  });
});

describe('the window event', () => {
  it('reaches a listener until it stops listening, and is silent for nothing', () => {
    const listener = vi.fn();
    const stop = listenForAiLimit(listener);
    raiseAiLimit(null);
    expect(listener).not.toHaveBeenCalled();
    raiseAiLimit(notice);
    expect(listener).toHaveBeenCalledWith(notice);
    stop();
    raiseAiLimit(notice);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does nothing where there is no window', () => {
    const { window } = globalThis;
    vi.stubGlobal('window', undefined);
    expect(() => raiseAiLimit(notice)).not.toThrow();
    vi.stubGlobal('window', window);
  });

  it('passes a response on untouched and raises the event for a stopped one', () => {
    const heard = vi.fn();
    const stop = listenForAiLimit(heard);
    const observer = { next: vi.fn(), error: vi.fn(), complete: vi.fn() };
    const tapped = aiLimitObserver(observer);
    const fine = { data: { a: 1 } };
    const stopped = { data: null, extensions: { ai_limit: refusal } };
    tapped.next(fine);
    expect(heard).not.toHaveBeenCalled();
    tapped.next(stopped);
    expect(heard).toHaveBeenCalledWith(notice);
    expect(observer.next.mock.calls).toEqual([[fine], [stopped]]);
    const failure = new Error('offline');
    tapped.error(failure);
    tapped.complete();
    expect(observer.error).toHaveBeenCalledWith(failure);
    expect(observer.complete).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('the figures', () => {
  it('gives a small amount the decimals it needs', () => {
    expect([aiUsd(0), aiUsd(0.000012), aiUsd(0.25), aiUsd(4), aiUsd(Number.NaN)]).toEqual(['$0', '$0.000012', '$0.2500', '$4.00', '$0']);
    expect([aiLimitUsd(5), aiLimitUsd(2.5)]).toEqual(['$5', '$2.50']);
  });

  it('groups tokens and keeps a share inside its bar', () => {
    expect(aiTokens(1234567)).toBe((1234567).toLocaleString());
    expect(aiTokens(Number.NaN)).toBe('0');
    expect([aiPercent(-4), aiPercent(33.4), aiPercent(180)]).toEqual([0, 33, 100]);
  });

  it('says what is left, never less than nothing', () => {
    expect(aiUsdLeft({ limit_usd: 5, used_usd: 1.5 })).toBe(3.5);
    expect(aiUsdLeft({ limit_usd: 5, used_usd: 9 })).toBe(0);
    expect(aiUsdLeft({ limit_usd: null, used_usd: 9 })).toBeNull();
  });
});

describe('the copy', () => {
  it('has a key for every state, period and request status, and a tone for every state', () => {
    expect(Object.keys(AI_STATE_KEYS)).toEqual(Object.keys(AI_STATE_TONES));
    expect(Object.values(AI_STATE_KEYS)).toContain('aiLimits.state.REACHED');
    expect(AI_PERIOD_KEYS.WEEK).toBe('aiLimits.period.WEEK');
    expect(AI_REQUEST_STATUS_KEYS.PENDING).toBe('aiLimits.request.status.PENDING');
    expect(AI_USAGE_PATH).toBe('/account/ai-usage');
  });

  it('tells a person’s own limit from a shared budget and from a switch-off', () => {
    expect(aiLimitCopyKeys({ scope: 'USER', reason: 'USD' }).title).toBe('aiLimits.dialog.title');
    expect(aiLimitCopyKeys({ scope: 'CHANNEL', reason: 'TOKENS' }).body).toBe('aiLimits.dialog.sharedBody');
    expect(aiLimitCopyKeys({ scope: 'APP', reason: 'BLOCKED' }).title).toBe('aiLimits.dialog.blockedTitle');
  });

  it('picks the one sentence that explains where the person stands', () => {
    expect(aiUsageMessageKey(usage())).toBe('aiLimits.page.fine');
    expect(aiUsageMessageKey(usage({ state: 'NEAR' }))).toBe('aiLimits.page.near');
    expect(aiUsageMessageKey(usage({ state: 'UNLIMITED' }))).toBe('aiLimits.page.unlimited');
    expect(aiUsageMessageKey(usage({ state: 'REACHED', can_use: false, stopped_by: 'USER' }))).toBe('aiLimits.page.stopped');
    expect(aiUsageMessageKey(usage({ state: 'BLOCKED', can_use: false, stopped_by: 'USER' }))).toBe('aiLimits.page.blocked');
    expect(aiUsageMessageKey(usage({ can_use: false, stopped_by: 'CHANNEL' }))).toBe('aiLimits.page.sharedStopped');
    expect(aiUsageMessageKey(usage({ enabled: false, state: 'REACHED' }))).toBe('aiLimits.page.off');
  });
});

describe('the page’s sentences', () => {
  it('says how much of the limit is used, or just how much', () => {
    expect(aiUsageHeadline(usage(), t)).toBe('aiLimits.page.used {"used":"$1.20","limit":"$5","period":"aiLimits.period.MONTH"}');
    expect(aiUsageHeadline(usage({ limit_usd: null }), t)).toBe('aiLimits.page.usedNoLimit {"used":"$1.20","period":"aiLimits.period.MONTH"}');
  });

  it('lists only the facts that say something', () => {
    const tokens = (1200).toLocaleString();
    expect(aiUsageFacts(usage(), t, at)).toEqual([
      'aiLimits.page.left {"left":"$3.80"}',
      `aiLimits.page.tokensUsed {"used":"${tokens}"}`,
      'aiLimits.page.calls#4',
      'aiLimits.page.resets {"date":"at 2027-01-01T00:00:00Z"}',
    ]);
    expect(aiUsageFacts(usage({ limit_usd: null, limit_tokens: 5000, bonus_usd: 2 }), t, at)).toEqual([
      `aiLimits.page.tokens {"used":"${tokens}","limit":"${(5000).toLocaleString()}"}`,
      'aiLimits.page.calls#4',
      'aiLimits.page.extra {"extra":"$2"}',
      'aiLimits.page.resets {"date":"at 2027-01-01T00:00:00Z"}',
    ]);
  });

  it('shows the biggest named lines, a handful at most', () => {
    const line = (key: string, cost: number, calls = 1) => ({ key, name: key, calls, total_tokens: 0, cost_usd: cost });
    const lines = [line('b', 1), line('a', 3), line('c', 1, 9), { ...line('', 8), name: '' }, line('d', 0.5), line('e', 0.4), line('f', 0.3)];
    expect(aiTopLines(lines).map((l) => l.key)).toEqual(['a', 'c', 'b', 'd', 'e']);
    expect(aiTopLines(lines, 1).map((l) => l.key)).toEqual(['a']);
    expect(aiUsageLineText(line('a', 3, 2), t)).toBe('$3.00 · aiLimits.page.calls#2');
  });

  it('says what was asked for, and what was given once it was', () => {
    const request: AiUsageRequest = { id: 'r1', requested_usd: 10, reason: 'why', status: 'PENDING', granted_usd: null, decision_note: '', created_at: '' };
    expect(aiRequestAmounts(request, t)).toBe('aiLimits.page.requested {"amount":"$10"}');
    expect(aiRequestAmounts({ ...request, granted_usd: 4 }, t)).toBe('aiLimits.page.requested {"amount":"$10"} · aiLimits.page.granted {"amount":"$4"}');
  });

  it('gives the dialog its figures, only as far as they are known', () => {
    expect(aiNoticeFacts(notice, t, at)).toEqual(['aiLimits.dialog.used {"used":"$5.01","limit":"$5"}', 'aiLimits.dialog.resets {"date":"at 2027-01-01T00:00:00Z"}']);
    expect(aiNoticeFacts(unknown, t, at)).toEqual([]);
    expect(aiNoticeFacts({ ...notice, reason: 'BLOCKED' }, t, at)).toEqual([]);
  });
});
