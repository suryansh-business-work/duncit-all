import { AutomationRunModel, type AutomationChannel, type WhatsappProvider } from '../../automation.model';
import { startRun, type StartRunInput } from '../../automation.engine';

/**
 * Which provider and number a new run is stamped with. The walk itself is the
 * integration suite's (automation.engine.int.test.ts); here the run has no
 * steps, so it completes at once and only what was created is in question.
 */

jest.mock('../../automation.vars', () => ({ initialVars: jest.fn(async () => ({ flow: { name: 'Bot' } })), withReply: jest.fn() }));
jest.mock('../../automation.nodes', () => ({ executeNode: jest.fn() }));

let create: jest.SpyInstance;

const input = (channel: AutomationChannel, over: Partial<StartRunInput> = {}): StartRunInput => ({
  flow: { id: 'flow-1', name: 'Bot', channel },
  graph: { nodes: [], edges: [] },
  contact: { name: 'Asha', phone: '919876543210', email: '' },
  text: '',
  subject: '',
  mode: 'TEST',
  deliver: false,
  ...over,
});

const created = () => create.mock.calls[0][0] as Record<string, unknown>;

beforeEach(() => {
  create = jest.spyOn(AutomationRunModel, 'create').mockImplementation((async (doc: Record<string, unknown>) => ({
    ...doc,
    steps: [],
    save: jest.fn().mockResolvedValue(undefined),
  })) as never);
});
afterEach(() => create.mockRestore());

describe('startRun — provider and number', () => {
  it.each<[WhatsappProvider, string]>([
    ['OPENWA', 'acc-2'],
    ['AISENSY', 'second'],
  ])('stamps a WhatsApp run with %s and its number %s', async (provider, account_key) => {
    const run = await startRun(input('WHATSAPP', { provider, account_key }));
    expect(created()).toMatchObject({ channel: 'WHATSAPP', provider, account_key });
    expect(run.status).toBe('COMPLETED');
  });

  it('stamps an empty number when the provider is known but no number is given', async () => {
    await startRun(input('WHATSAPP', { provider: 'OPENWA' }));
    expect(created()).toMatchObject({ provider: 'OPENWA', account_key: '' });
  });

  it('leaves both off a WhatsApp run started without a provider, as runs were before providers existed', async () => {
    await startRun(input('WHATSAPP', { account_key: 'acc-2' }));
    expect(created()).not.toHaveProperty('provider');
    expect(created()).not.toHaveProperty('account_key');
  });

  it('never stamps an email run, whatever it is handed', async () => {
    await startRun(input('EMAIL', { provider: 'OPENWA', account_key: 'acc-2' }));
    expect(created()).toMatchObject({ channel: 'EMAIL' });
    expect(created()).not.toHaveProperty('provider');
    expect(created()).not.toHaveProperty('account_key');
  });
});
