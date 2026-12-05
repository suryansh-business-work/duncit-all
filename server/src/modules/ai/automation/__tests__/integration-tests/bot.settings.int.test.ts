import { GraphQLError } from 'graphql';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { AisensyAccountModel } from '@modules/platform/aisensy/aisensy.accounts.model';
import { DEFAULT_TAKEOVER_HOURS, MAX_TAKEOVER_HOURS } from '../../automation.model';
import {
  assertNumbersExist,
  botIssues,
  botSettings,
  MAX_BOT_NUMBERS,
  MAX_TEST_NUMBERS,
  testAccountOf,
} from '../../bot/bot.settings';

const linkOpenWa = (...keys: string[]) => WaConnectionModel.insertMany(keys.map((key) => ({ key, session_id: '' })));
const addAisensy = (key: string) => AisensyAccountModel.create({ key, label: key });

async function badInput(promise: Promise<unknown>, message: string | RegExp): Promise<void> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(GraphQLError);
  expect((error as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
  expect((error as GraphQLError).message).toMatch(message);
}

describe('assertNumbersExist', () => {
  it('refuses more numbers than a bot can run on, before looking anything up', async () => {
    const keys = Array.from({ length: MAX_BOT_NUMBERS + 1 }, (_, index) => `acc${index}`);
    await badInput(assertNumbersExist('OPENWA', keys), `A bot runs on up to ${MAX_BOT_NUMBERS} numbers`);
  });

  it('accepts linked OpenWA accounts and names the first one that is not linked', async () => {
    await linkOpenWa('acc1', 'acc2');
    await expect(assertNumbersExist('OPENWA', ['acc1', 'acc2'])).resolves.toBeUndefined();
    await badInput(assertNumbersExist('OPENWA', ['acc1', 'ghost', 'other']), 'No linked OpenWA number "ghost" — link it in Numbers first');
  });

  it('does not take an AiSensy number for an OpenWA account', async () => {
    await addAisensy('sales');
    await badInput(assertNumbersExist('OPENWA', ['sales']), /No linked OpenWA number "sales"/);
  });

  it('accepts the AiSensy main number and added numbers, and refuses an unknown one', async () => {
    await addAisensy('sales');
    await expect(assertNumbersExist('AISENSY', ['default', 'sales'])).resolves.toBeUndefined();
    await badInput(assertNumbersExist('AISENSY', ['default', 'support']), 'No AiSensy number "support" — add it in Numbers first');
  });
});

describe('botSettings', () => {
  it('fills a new bot with the defaults: AiSensy, no numbers, no test mode, the default takeover', async () => {
    await expect(botSettings({}, null)).resolves.toEqual({
      provider: 'AISENSY',
      numbers: [],
      test_mode: false,
      test_numbers: [],
      takeover_hours: DEFAULT_TAKEOVER_HOURS,
    });
  });

  it('keeps what an existing bot has for every field the input leaves out', async () => {
    const existing = { provider: 'OPENWA' as const, numbers: ['acc1'], test_mode: true, test_numbers: ['919876543210'], takeover_hours: 12 };
    await expect(botSettings({}, existing)).resolves.toEqual(existing);
  });

  it('reads an existing bot saved before bot settings as an AiSensy bot with nothing set', async () => {
    await expect(botSettings({ provider: null, numbers: null, test_mode: null, test_numbers: null, takeover_hours: null }, {})).resolves.toEqual({
      provider: 'AISENSY',
      numbers: [],
      test_mode: false,
      test_numbers: [],
      takeover_hours: DEFAULT_TAKEOVER_HOURS,
    });
  });

  it('trims and de-duplicates the numbers given, and checks they belong to the provider', async () => {
    await linkOpenWa('acc1', 'acc2');
    const settings = await botSettings({ provider: 'OPENWA', numbers: [' acc1 ', 'acc2', 'acc1', ''] }, null);
    expect(settings.numbers).toEqual(['acc1', 'acc2']);
    await badInput(botSettings({ provider: 'OPENWA', numbers: ['acc3'] }, null), /No linked OpenWA number "acc3"/);
  });

  it("checks new numbers against the existing bot's provider when the input names none", async () => {
    await addAisensy('sales');
    const settings = await botSettings({ numbers: ['sales'] }, { provider: 'AISENSY', numbers: [] });
    expect(settings).toEqual(expect.objectContaining({ provider: 'AISENSY', numbers: ['sales'] }));
    await badInput(botSettings({ numbers: ['sales'] }, { provider: 'OPENWA' }), /No linked OpenWA number "sales"/);
  });

  it('accepts an empty list of numbers, switching the bot off everywhere', async () => {
    const settings = await botSettings({ numbers: [] }, { provider: 'OPENWA', numbers: ['acc1'] });
    expect(settings.numbers).toEqual([]);
  });

  it('cleans test numbers: drops the plus sign, trims and de-duplicates', async () => {
    const settings = await botSettings({ test_mode: true, test_numbers: ['+919876543210', ' 919876543210 ', '447700900123', ' '] }, null);
    expect(settings.test_mode).toBe(true);
    expect(settings.test_numbers).toEqual(['919876543210', '447700900123']);
  });

  it('refuses more test numbers than allowed', async () => {
    const many = Array.from({ length: MAX_TEST_NUMBERS + 1 }, (_, index) => `4477009${String(index).padStart(5, '0')}`);
    await badInput(botSettings({ test_numbers: many }, null), `Add up to ${MAX_TEST_NUMBERS} test numbers`);
  });

  it('refuses a test number that is not a WhatsApp number', async () => {
    await badInput(botSettings({ test_numbers: ['919876543210', '12'] }, null), '"12" is not a WhatsApp number — use digits with the country code');
    await badInput(botSettings({ test_numbers: ['911234567890'] }, null), /"911234567890" is not a WhatsApp number/);
  });

  it('accepts a takeover of 0 to the most hours, in whole hours only', async () => {
    expect((await botSettings({ takeover_hours: 0 }, null)).takeover_hours).toBe(0);
    expect((await botSettings({ takeover_hours: MAX_TAKEOVER_HOURS }, null)).takeover_hours).toBe(MAX_TAKEOVER_HOURS);
    const message = `Takeover lasts a whole number of hours from 0 to ${MAX_TAKEOVER_HOURS}`;
    await badInput(botSettings({ takeover_hours: 1.5 }, null), message);
    await badInput(botSettings({ takeover_hours: -1 }, null), message);
    await badInput(botSettings({ takeover_hours: MAX_TAKEOVER_HOURS + 1 }, null), message);
  });

  it('lets the input turn test mode off on a bot that had it on', async () => {
    const settings = await botSettings({ test_mode: false }, { test_mode: true, test_numbers: ['919876543210'] });
    expect(settings.test_mode).toBe(false);
    expect(settings.test_numbers).toEqual(['919876543210']);
  });
});

describe('botIssues', () => {
  it('finds nothing for an email flow', () => {
    expect(botIssues({ channel: 'EMAIL', provider: 'OPENWA', numbers: [], test_mode: true, test_numbers: [] })).toEqual([]);
  });

  it('wants an OpenWA bot on at least one number', () => {
    expect(botIssues({ channel: 'WHATSAPP', provider: 'OPENWA', numbers: [] })).toEqual([
      { node_id: null, message: 'Switch the bot on for at least one number' },
    ]);
  });

  it('lets an AiSensy bot with no numbers answer on the main number', () => {
    expect(botIssues({ channel: 'WHATSAPP', provider: 'AISENSY', numbers: [] })).toEqual([]);
    expect(botIssues({ channel: 'WHATSAPP' })).toEqual([]);
  });

  it('wants a test number while test mode is on', () => {
    expect(botIssues({ channel: 'WHATSAPP', provider: 'AISENSY', test_mode: true })).toEqual([
      { node_id: null, message: 'Add a test number, or turn test mode off' },
    ]);
    expect(botIssues({ channel: 'WHATSAPP', provider: 'AISENSY', test_mode: true, test_numbers: ['919876543210'] })).toEqual([]);
  });

  it('names every issue at once', () => {
    expect(botIssues({ channel: 'WHATSAPP', provider: 'OPENWA', numbers: [], test_mode: true, test_numbers: [] })).toHaveLength(2);
  });
});

describe('testAccountOf', () => {
  it('is empty for an email flow', async () => {
    await expect(testAccountOf({ channel: 'EMAIL', provider: 'AISENSY', numbers: ['sales'] }, 'sales')).resolves.toBe('');
  });

  it("is the number asked for when it is one of the provider's", async () => {
    await linkOpenWa('acc1', 'acc2');
    await expect(testAccountOf({ channel: 'WHATSAPP', provider: 'OPENWA', numbers: ['acc1'] }, 'acc2')).resolves.toBe('acc2');
  });

  it('refuses a number asked for that the provider does not have', async () => {
    await badInput(testAccountOf({ channel: 'WHATSAPP', provider: 'AISENSY', numbers: [] }, 'nope'), /No AiSensy number "nope"/);
  });

  it("is the bot's first number when none is asked for, else the default number", async () => {
    await expect(testAccountOf({ channel: 'WHATSAPP', provider: 'OPENWA', numbers: ['acc2', 'acc1'] }, null)).resolves.toBe('acc2');
    await expect(testAccountOf({ channel: 'WHATSAPP', provider: 'AISENSY', numbers: [] })).resolves.toBe('default');
    await expect(testAccountOf({ channel: 'WHATSAPP', provider: 'OPENWA', numbers: [] })).resolves.toBe('default');
  });
});
