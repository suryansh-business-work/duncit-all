import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { waAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import type { WaConnectionRow } from '@modules/crm/whatsapp/whatsapp.service';
import { OpenWaSettingsModel, OPENWA_SETTINGS_KEY } from '@modules/platform/openwa/openwa.model';
import { AisensyAccountModel } from '@modules/platform/aisensy/aisensy.accounts.model';
import { projectRequest } from '@modules/platform/aisensy/aisensy.project';
import { sealToken } from '@modules/crm/marketing/social/social.tokens';
import { AutomationFlowModel } from '../../automation.model';
import { botNumbers, checkAisensyNumber } from '../../bot/bot.numbers';

// External I/O only: Tech-portal values, the OpenWA gateway's account list and AiSensy's HTTP API.
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/crm/whatsapp/whatsapp.accounts', () => ({ waAccounts: { list: jest.fn() } }));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({ projectRequest: jest.fn() }));

const env: Record<string, string> = {};
const listAccounts = waAccounts.list as jest.MockedFunction<typeof waAccounts.list>;
const project = projectRequest as jest.MockedFunction<typeof projectRequest>;

beforeEach(() => {
  for (const key of Object.keys(env)) delete env[key];
  (getRuntimeEnvValue as jest.MockedFunction<typeof getRuntimeEnvValue>).mockImplementation(async (key: string) => env[key] ?? '');
});

/** The fields of a linked account the Numbers page reads; the rest of the gateway row does not matter here. */
interface GatewayAccount {
  key: string;
  phone: string | null;
  push_name: string;
  status?: string;
  engine?: string;
}
const account = (fields: GatewayAccount) => fields as unknown as WaConnectionRow;

async function bots() {
  await AutomationFlowModel.create([
    { name: 'Sales', channel: 'WHATSAPP', provider: 'OPENWA', numbers: ['acc1', 'acc2'], status: 'ACTIVE' },
    { name: 'Tester', channel: 'WHATSAPP', provider: 'OPENWA', numbers: ['acc1'], status: 'DRAFT', test_mode: true },
    { name: 'Main', channel: 'WHATSAPP', provider: 'AISENSY', numbers: [], status: 'ACTIVE' },
    { name: 'Second', channel: 'WHATSAPP', provider: 'AISENSY', numbers: ['sales'], status: 'PAUSED' },
    { name: 'Mailer', channel: 'EMAIL', status: 'ACTIVE' },
  ]);
}

describe('botNumbers — OpenWA', () => {
  it('lists the linked accounts, each with the OpenWA bots switched on for it', async () => {
    await bots();
    listAccounts.mockResolvedValue([
      account({ key: 'acc1', phone: '919876543210', push_name: 'Duncit Care', status: 'CONNECTED', engine: 'whatsapp-web.js' }),
      account({ key: 'acc2', phone: '919811111111', push_name: '', status: 'CONNECTING', engine: 'baileys' }),
      account({ key: 'acc3', phone: null, push_name: '' }),
    ]);

    const overview = await botNumbers('OPENWA');

    expect(listAccounts).toHaveBeenCalledWith({ refresh: false });
    expect(overview.provider).toBe('OPENWA');
    expect(overview.events_enabled).toBe(true);
    expect(overview.webhook_secret_set).toBe(true);
    const [first, second, third] = overview.numbers;
    // The bots on a number come in the order the flows are read, which Mongo does not fix.
    const byName = [...first.bots].sort((a, b) => a.name.localeCompare(b.name));
    expect({ ...first, bots: byName }).toEqual({
      key: 'acc1',
      provider: 'OPENWA',
      label: 'Duncit Care',
      phone: '919876543210',
      status: 'CONNECTED',
      ready: true,
      engine: 'whatsapp-web.js',
      webhook_url: '',
      bots: [
        { id: expect.any(String), name: 'Sales', status: 'ACTIVE', test_mode: false },
        { id: expect.any(String), name: 'Tester', status: 'DRAFT', test_mode: true },
      ],
    });
    expect(second).toEqual(expect.objectContaining({ label: '919811111111', status: 'CONNECTING', ready: false, engine: 'baileys', bots: [expect.objectContaining({ name: 'Sales' })] }));
    expect(third).toEqual(expect.objectContaining({ label: 'Account 3', phone: '', status: 'DISCONNECTED', ready: false, engine: '', bots: [] }));
  });

  it('says when the gateway events are switched off, since then no bot hears anything', async () => {
    listAccounts.mockResolvedValue([]);
    await OpenWaSettingsModel.create({ key: OPENWA_SETTINGS_KEY, events_enabled: false });

    const overview = await botNumbers('OPENWA');

    expect(overview.events_enabled).toBe(false);
    expect(overview.numbers).toEqual([]);
  });
});

describe('botNumbers — AiSensy', () => {
  it('lists the main number and the added ones, with their webhook address and AiSensy bots', async () => {
    await bots();
    Object.assign(env, { SERVER_URL: 'https://api.duncit.test/', AISENSY_API_KEY: 'main-key', AISENSY_WEBHOOK_SECRET: 's3cret' });
    await AisensyAccountModel.create([
      { key: 'sales', label: 'Sales', phone: '919811111111', project_api_key: sealToken('pk'), created_at: new Date('2026-11-01T00:00:00.000Z') },
      { key: 'blank', label: 'Blank', created_at: new Date('2026-11-02T00:00:00.000Z') },
    ]);

    const overview = await botNumbers('AISENSY');

    expect(overview).toEqual(expect.objectContaining({ provider: 'AISENSY', events_enabled: true, webhook_secret_set: true }));
    expect(overview.numbers.map((row) => [row.key, row.status, row.ready, row.webhook_url])).toEqual([
      ['default', 'READY', true, 'https://api.duncit.test/automation/whatsapp/inbound'],
      ['sales', 'READY', true, 'https://api.duncit.test/automation/whatsapp/inbound/sales'],
      ['blank', 'NEEDS_KEYS', false, 'https://api.duncit.test/automation/whatsapp/inbound/blank'],
    ]);
    expect(overview.numbers[0]).toEqual(expect.objectContaining({ provider: 'AISENSY', label: 'Main number (Tech portal)', phone: '', engine: '' }));
    expect(overview.numbers[0].bots.map((bot) => bot.name)).toEqual(['Main']);
    expect(overview.numbers[1]).toEqual(expect.objectContaining({ label: 'Sales', phone: '919811111111' }));
    expect(overview.numbers[1].bots.map((bot) => bot.name)).toEqual(['Second']);
    expect(overview.numbers[2].bots).toEqual([]);
  });

  it('says when the webhook secret is missing, since then every incoming message is refused', async () => {
    Object.assign(env, { SERVER_URL: 'https://api.duncit.test' });

    const overview = await botNumbers('AISENSY');

    expect(overview.webhook_secret_set).toBe(false);
    expect(overview.numbers).toHaveLength(1);
    expect(overview.numbers[0]).toEqual(expect.objectContaining({ key: 'default', status: 'NEEDS_KEYS', ready: false }));
  });
});

describe('checkAisensyNumber', () => {
  it("asks AiSensy about the number and keeps the phone it reports on the number's row", async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales' });
    project.mockResolvedValue({
      data: {
        wa_number: '+91 98765 43210',
        wa_display_name: 'Duncit Sales',
        wa_quality_rating: 'GREEN',
        wa_messaging_tier: 'TIER_2K',
        status: 'LIVE',
        credit: 250000,
        billing_currency: 'INR',
      },
    });

    const result = await checkAisensyNumber('sales');

    expect(project).toHaveBeenCalledWith('', undefined, undefined, 'sales');
    expect(result).toEqual({
      key: 'sales',
      phone: '+91 98765 43210',
      name: 'Duncit Sales',
      quality: 'GREEN',
      tier: 'TIER_2K',
      status: 'LIVE',
      balance: expect.any(Number),
      currency: 'INR',
    });
    expect((await AisensyAccountModel.findOne({ key: 'sales' }).lean())?.phone).toBe('919876543210');
  });

  it('passes an AiSensy failure through and stores nothing', async () => {
    await AisensyAccountModel.create({ key: 'sales', label: 'Sales' });
    project.mockRejectedValue(new Error('AiSensy Project API: GET → HTTP 401'));

    await expect(checkAisensyNumber('sales')).rejects.toThrow('HTTP 401');
    expect((await AisensyAccountModel.findOne({ key: 'sales' }).lean())?.phone).toBe('');
  });
});
