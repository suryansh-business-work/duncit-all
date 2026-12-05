import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { MCP_CLIENT_APP } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { listAisensyAccounts, removeAisensyAccount, saveAisensyAccount } from '@modules/platform/aisensy/aisensy.accounts';
import { whatsappBotResolvers } from '../../bot/bot.resolver';
import { toPubFlow } from '../../automation.service';
import { botNumbers, checkAisensyNumber } from '../../bot/bot.numbers';
import { botEventsTable } from '../../bot/bot.events';
import { botMcpCallsTable, botSessionsTable } from '../../bot/bot.sessions';
import { pauseChat, releaseChat } from '../../bot/bot.state';
import { setBotNumbers } from '../../bot/bot.control';

jest.mock('@modules/platform/aisensy/aisensy.accounts', () => ({
  listAisensyAccounts: jest.fn(),
  removeAisensyAccount: jest.fn(),
  saveAisensyAccount: jest.fn(),
}));
jest.mock('../../automation.service', () => ({ automationService: {}, toPubFlow: jest.fn(), toPubRun: jest.fn() }));
jest.mock('../../automation.options', () => ({ automationOptions: jest.fn() }));
jest.mock('../../bot/bot.numbers', () => ({ botNumbers: jest.fn(), checkAisensyNumber: jest.fn() }));
jest.mock('../../bot/bot.events', () => ({ botEventsTable: jest.fn() }));
jest.mock('../../bot/bot.sessions', () => ({ botMcpCallsTable: jest.fn(), botSessionsTable: jest.fn() }));
jest.mock('../../bot/bot.state', () => ({ pauseChat: jest.fn(), releaseChat: jest.fn() }));
jest.mock('../../bot/bot.control', () => ({ setBotNumbers: jest.fn() }));

type Resolver = (parent: unknown, args: unknown, ctx: GraphQLContext) => unknown;
const Q = whatsappBotResolvers.Query as unknown as Record<string, Resolver>;
const M = whatsappBotResolvers.Mutation as unknown as Record<string, Resolver>;

const agents = makeContext({ id: 'a1', email: 'agents@duncit.com', roles: ['AGENTS_MANAGER'] });
const ai = makeContext({ id: 'a2', roles: ['AI_MANAGER'] });
const crm = makeContext({ id: 'c1', roles: ['CRM_MANAGER'] });
const anonymous = makeContext(null);
const overMcp: GraphQLContext = { ...agents, client: { surface: 'PORTALS', app: MCP_CLIENT_APP } };

const UNTIL = new Date('2026-12-05T18:00:00.000Z');

beforeEach(() => {
  (pauseChat as jest.Mock).mockResolvedValue(UNTIL);
  (setBotNumbers as jest.Mock).mockResolvedValue({ id: 'flow-1' });
  (toPubFlow as jest.Mock).mockImplementation((flow: { id: string }) => ({ pub: flow.id }));
});

const forbidden = expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) });
const badInput = (message: string) => expect.objectContaining({ message, extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) });

describe('who may use the bot operations', () => {
  const calls: Array<[string, () => unknown]> = [
    ['whatsappBotNumbers', () => Q.whatsappBotNumbers({}, { provider: 'OPENWA' }, crm)],
    ['aisensyNumbers', () => Q.aisensyNumbers({}, {}, crm)],
    ['whatsappBotEventsTable', () => Q.whatsappBotEventsTable({}, { provider: 'OPENWA' }, crm)],
    ['whatsappBotSessionsTable', () => Q.whatsappBotSessionsTable({}, { provider: 'OPENWA' }, crm)],
    ['whatsappBotMcpCallsTable', () => Q.whatsappBotMcpCallsTable({}, {}, crm)],
    ['saveAisensyNumber', () => M.saveAisensyNumber({}, { input: { key: 'second' } }, crm)],
    ['removeAisensyNumber', () => M.removeAisensyNumber({}, { key: 'second' }, crm)],
    ['checkAisensyNumber', () => M.checkAisensyNumber({}, { key: 'second' }, crm)],
    ['releaseWhatsappBotChat', () => M.releaseWhatsappBotChat({}, { provider: 'OPENWA', account_key: 'a', contact: '919811112222' }, crm)],
  ];

  it.each(calls)('%s refuses a role outside the Agents and AI consoles', (_name, call) => {
    expect(call).toThrow(expect.objectContaining({ message: 'Access Denied' }));
  });

  it('refuses the async mutations to an outside role and to no one signed in', async () => {
    await expect(M.setWhatsappBotNumbers({}, { flow_id: 'f', numbers: [] }, crm)).rejects.toEqual(forbidden);
    await expect(
      M.pauseWhatsappBotChat({}, { provider: 'OPENWA', account_key: 'a', contact: '919811112222', hours: 2 }, anonymous)
    ).rejects.toThrow();
    expect(setBotNumbers).not.toHaveBeenCalled();
    expect(pauseChat).not.toHaveBeenCalled();
  });
});

describe('queries', () => {
  it('lists the numbers for the provider asked, and refuses an unknown provider', () => {
    Q.whatsappBotNumbers({}, { provider: 'AISENSY' }, agents);
    expect(botNumbers).toHaveBeenCalledWith('AISENSY');
    expect(() => Q.whatsappBotNumbers({}, { provider: 'TWILIO' }, agents)).toThrow(badInput('Pick AiSensy or OpenWA'));
  });

  it('lists the AiSensy numbers and reads the bot tables with their query', () => {
    const query = { page: 2, page_size: 25 };
    Q.aisensyNumbers({}, {}, ai);
    Q.whatsappBotEventsTable({}, { provider: 'OPENWA', query }, ai);
    Q.whatsappBotSessionsTable({}, { provider: 'AISENSY', query }, ai);
    Q.whatsappBotMcpCallsTable({}, { query }, ai);
    expect(listAisensyAccounts).toHaveBeenCalledTimes(1);
    expect(botEventsTable).toHaveBeenCalledWith('OPENWA', query);
    expect(botSessionsTable).toHaveBeenCalledWith('AISENSY', query);
    expect(botMcpCallsTable).toHaveBeenCalledWith(query);
  });
});

describe('saveAisensyNumber', () => {
  it('saves as the signed-in person in the portal, keys included', () => {
    const input = { key: 'second', label: 'Sales', api_key: 'k1', project_api_key: 'p1' };
    M.saveAisensyNumber({}, { input }, agents);
    expect(saveAisensyAccount).toHaveBeenCalledWith(input, 'agents@duncit.com');
  });

  it('saves with a blank actor when the person has no email', () => {
    M.saveAisensyNumber({}, { input: { key: 'second' } }, ai);
    expect(saveAisensyAccount).toHaveBeenCalledWith({ key: 'second' }, '');
  });

  it.each([
    ['a campaign key', { api_key: 'k1' }],
    ['a project key', { project_api_key: 'p1' }],
  ])('refuses %s typed over MCP', (_label, keys) => {
    expect(() => M.saveAisensyNumber({}, { input: { key: 'second', ...keys } }, overMcp)).toThrow(
      expect.objectContaining({
        message: 'AiSensy keys are entered by a person in Agents › AiSensy › Numbers, never over MCP',
        extensions: { code: 'FORBIDDEN' },
      })
    );
    expect(saveAisensyAccount).not.toHaveBeenCalled();
  });

  it('lets MCP save a number’s label and project id when no key is given, blank keys included', () => {
    M.saveAisensyNumber({}, { input: { key: 'second', label: 'Sales', api_key: '  ', project_api_key: '' } }, overMcp);
    M.saveAisensyNumber({}, { input: { key: 'third' } }, overMcp);
    expect(saveAisensyAccount).toHaveBeenCalledTimes(2);
    expect(saveAisensyAccount).toHaveBeenLastCalledWith({ key: 'third' }, 'agents@duncit.com');
  });
});

describe('number and flow mutations', () => {
  it('removes and checks an AiSensy number by key', () => {
    M.removeAisensyNumber({}, { key: 'second' }, agents);
    M.checkAisensyNumber({}, { key: 'second' }, agents);
    expect(removeAisensyAccount).toHaveBeenCalledWith('second');
    expect(checkAisensyNumber).toHaveBeenCalledWith('second');
  });

  it('switches a bot’s numbers as the signed-in person and answers the public flow', async () => {
    await expect(M.setWhatsappBotNumbers({}, { flow_id: 'flow-1', numbers: ['acc-2'] }, agents)).resolves.toEqual({ pub: 'flow-1' });
    expect(setBotNumbers).toHaveBeenCalledWith('flow-1', ['acc-2'], 'agents@duncit.com');
  });
});

describe('pauseWhatsappBotChat / releaseWhatsappBotChat', () => {
  it('pauses a chat with the given reason and answers the end time', async () => {
    const answer = await M.pauseWhatsappBotChat(
      {},
      { provider: 'OPENWA', account_key: 'acc-2', contact: '+91 98111-12222', hours: 6, reason: '  VIP  ' },
      agents
    );
    expect(answer).toBe(UNTIL.toISOString());
    expect(pauseChat).toHaveBeenCalledWith({ provider: 'OPENWA', account_key: 'acc-2', contact_key: '919811112222' }, 6, 'VIP');
  });

  it('names who paused it when no reason is given, or "a person" when they have no email', async () => {
    await M.pauseWhatsappBotChat({}, { provider: 'AISENSY', account_key: 'default', contact: '919811112222', hours: 1, reason: ' ' }, agents);
    expect(pauseChat).toHaveBeenLastCalledWith(expect.anything(), 1, 'Paused by agents@duncit.com');
    await M.pauseWhatsappBotChat({}, { provider: 'AISENSY', account_key: 'default', contact: '919811112222', hours: 1 }, ai);
    expect(pauseChat).toHaveBeenLastCalledWith(expect.anything(), 1, 'Paused by a person');
  });

  it.each([
    ['7 digits', '1234567', false],
    ['8 digits', '12345678', true],
    ['15 digits', '123456789012345', true],
    ['16 digits', '1234567890123456', false],
    ['no digits', 'abc', false],
  ])('takes a contact of %s: valid=%p', async (_label, contact, ok) => {
    const call = M.pauseWhatsappBotChat({}, { provider: 'OPENWA', account_key: 'a', contact, hours: 1 }, agents);
    if (ok) {
      await expect(call).resolves.toBe(UNTIL.toISOString());
    } else {
      await expect(call).rejects.toEqual(badInput('Give the contact as digits with the country code'));
    }
  });

  it('refuses an unknown provider before pausing', async () => {
    await expect(
      M.pauseWhatsappBotChat({}, { provider: 'X', account_key: 'a', contact: '919811112222', hours: 1 }, agents)
    ).rejects.toEqual(badInput('Pick AiSensy or OpenWA'));
    expect(pauseChat).not.toHaveBeenCalled();
  });

  it('releases a chat as the signed-in person, validating provider and contact', () => {
    M.releaseWhatsappBotChat({}, { provider: 'OPENWA', account_key: 'acc-2', contact: '+919811112222' }, agents);
    expect(releaseChat).toHaveBeenCalledWith({ provider: 'OPENWA', account_key: 'acc-2', contact_key: '919811112222' }, 'agents@duncit.com');
    expect(() => M.releaseWhatsappBotChat({}, { provider: 'OPENWA', account_key: 'a', contact: '12' }, agents)).toThrow(
      badInput('Give the contact as digits with the country code')
    );
    expect(() => M.releaseWhatsappBotChat({}, { provider: 'nope', account_key: 'a', contact: '919811112222' }, agents)).toThrow(
      badInput('Pick AiSensy or OpenWA')
    );
  });
});
