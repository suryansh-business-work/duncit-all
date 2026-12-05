import { DEFAULT_TAKEOVER_HOURS } from '../../automation.model';
import {
  admitsSender,
  DEFAULT_NUMBER,
  numbersOf,
  providerOf,
  servesNumber,
  takeoverHoursOf,
  waitingRunFilter,
} from '../../bot/bot.routing';

/** Which bot hears a message: numbers, test mode, takeover hours and the waiting-run lookup. */

describe('providerOf', () => {
  it('reads the saved provider and treats a bot saved before providers existed as AiSensy', () => {
    expect(providerOf({ provider: 'OPENWA' })).toBe('OPENWA');
    expect(providerOf({ provider: 'AISENSY' })).toBe('AISENSY');
    expect(providerOf({})).toBe('AISENSY');
  });
});

describe('numbersOf / servesNumber', () => {
  it('uses the numbers a bot is switched on for, dropping blanks', () => {
    expect(numbersOf({ provider: 'OPENWA', numbers: ['', 'acc-2', 'acc-3'] })).toEqual(['acc-2', 'acc-3']);
    expect(numbersOf({ provider: 'AISENSY', numbers: ['second'] })).toEqual(['second']);
  });

  it('puts an AiSensy bot with no numbers on the main number, as before numbers existed', () => {
    expect(numbersOf({ provider: 'AISENSY', numbers: [] })).toEqual([DEFAULT_NUMBER]);
    expect(numbersOf({})).toEqual([DEFAULT_NUMBER]);
    expect(numbersOf({ provider: 'AISENSY', numbers: [''] })).toEqual([DEFAULT_NUMBER]);
  });

  it('leaves an OpenWA bot with no numbers answering nowhere', () => {
    expect(numbersOf({ provider: 'OPENWA' })).toEqual([]);
    expect(numbersOf({ provider: 'OPENWA', numbers: [''] })).toEqual([]);
    expect(servesNumber({ provider: 'OPENWA' }, DEFAULT_NUMBER)).toBe(false);
  });

  it('serves only the listed numbers', () => {
    expect(servesNumber({ provider: 'OPENWA', numbers: ['acc-2'] }, 'acc-2')).toBe(true);
    expect(servesNumber({ provider: 'OPENWA', numbers: ['acc-2'] }, 'acc-3')).toBe(false);
    expect(servesNumber({}, DEFAULT_NUMBER)).toBe(true);
    expect(servesNumber({}, 'second')).toBe(false);
  });
});

describe('admitsSender', () => {
  it('admits everyone outside test mode', () => {
    expect(admitsSender({ test_mode: false, test_numbers: [] }, '919811112222')).toBe(true);
    expect(admitsSender({}, '919811112222')).toBe(true);
  });

  it('admits only the test numbers in test mode', () => {
    const flow = { test_mode: true, test_numbers: ['919811112222'] };
    expect(admitsSender(flow, '919811112222')).toBe(true);
    expect(admitsSender(flow, '919833334444')).toBe(false);
    expect(admitsSender({ test_mode: true }, '919811112222')).toBe(false);
  });
});

describe('takeoverHoursOf', () => {
  it('keeps a saved number, zero included, and falls back to the default otherwise', () => {
    expect(takeoverHoursOf({ takeover_hours: 12 })).toBe(12);
    expect(takeoverHoursOf({ takeover_hours: 0 })).toBe(0);
    expect(takeoverHoursOf({})).toBe(DEFAULT_TAKEOVER_HOURS);
  });
});

describe('waitingRunFilter', () => {
  it('matches runs saved before providers existed only on the AiSensy main number', () => {
    expect(waitingRunFilter('AISENSY', DEFAULT_NUMBER, '919811112222')).toEqual({
      status: 'WAITING_REPLY',
      mode: 'LIVE',
      channel: 'WHATSAPP',
      contact_key: '919811112222',
      provider: { $in: ['AISENSY', null] },
      account_key: { $in: [DEFAULT_NUMBER, null, ''] },
    });
  });

  it('matches the exact provider and number everywhere else', () => {
    expect(waitingRunFilter('AISENSY', 'second', '919811112222')).toMatchObject({ provider: 'AISENSY', account_key: 'second' });
    expect(waitingRunFilter('OPENWA', DEFAULT_NUMBER, '919811112222')).toMatchObject({
      provider: 'OPENWA',
      account_key: DEFAULT_NUMBER,
      contact_key: '919811112222',
    });
  });
});
