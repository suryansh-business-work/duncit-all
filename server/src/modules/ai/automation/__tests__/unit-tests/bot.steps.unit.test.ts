import { DEFAULT_TAKEOVER_HOURS, MAX_TAKEOVER_HOURS, type AutomationNode, type IAutomationRun } from '../../automation.model';
import type { StepContext } from '../../automation.types';
import { handoverStep, keywordRouterStep } from '../../bot/bot.steps';
import { pauseChat } from '../../bot/bot.state';

jest.mock('../../bot/bot.state', () => ({ pauseChat: jest.fn(), noteBotSent: jest.fn() }));
// bot.send (for chatOf) imports the senders; none of them is called by these steps.
jest.mock('../../bot/bot.events', () => ({ recordBotEvent: jest.fn() }));
jest.mock('@modules/crm/whatsapp/whatsapp.service', () => ({ whatsappService: { getConnection: jest.fn() } }));
jest.mock('@modules/crm/whatsapp/whatsapp.messages', () => ({
  assertMaySend: jest.fn(),
  assertMayWrite: jest.fn(),
  checkContent: jest.fn(),
  deliver: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.session', () => ({ sendSessionText: jest.fn() }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: {} }));
jest.mock('@modules/crm/marketing/waCampaign.recipients', () => ({ WA_VARIABLES: [] }));

const mockPause = pauseChat as jest.Mock;

const run = (over: Partial<IAutomationRun> = {}) =>
  ({
    _id: 'run-1',
    flow_id: 'flow-9',
    flow_name: 'Front desk',
    contact: { name: 'Asha', phone: '919876543210', email: '' },
    ...over,
  }) as unknown as IAutomationRun;

const ctx = (kind: string, data: Record<string, unknown>, over: Partial<StepContext> = {}): StepContext => ({
  run: run(),
  node: { id: 'n1', kind, x: 0, y: 0, data } as AutomationNode,
  vars: { message: { text: 'What is the PRICE of a pod?' }, menu: { choice: '2' }, contact: { name: 'Asha' } },
  live: true,
  test: false,
  ...over,
});

describe('keywordRouterStep', () => {
  const routes = [{ keywords: 'book, reserve' }, { keywords: '' }, { keywords: 'price,cost' }];

  it('takes the first route whose keywords appear in the message, read case-blind', () => {
    expect(keywordRouterStep(ctx('keyword_router', { routes }))).toEqual({
      handle: 'route:2',
      status: 'OK',
      detail: 'Matched route 3 (price,cost)',
    });
  });

  it('never matches a route with no keywords, so it cannot swallow every message', () => {
    const result = keywordRouterStep(ctx('keyword_router', { routes: [{ keywords: '' }] }));
    expect(result).toEqual({ handle: 'other', status: 'OK', detail: 'No route matched — took Other' });
  });

  it('takes Other when nothing matches, and when there are no routes at all', () => {
    expect(keywordRouterStep(ctx('keyword_router', { routes: [{ keywords: 'refund' }] })).handle).toBe('other');
    expect(keywordRouterStep(ctx('keyword_router', {})).handle).toBe('other');
  });

  it('reads a chosen input instead of the message when the step names one', () => {
    const result = keywordRouterStep(ctx('keyword_router', { input: '{{menu.choice}}', routes: [{ keywords: '1' }, { keywords: '2' }] }));
    expect(result).toEqual({ handle: 'route:1', status: 'OK', detail: 'Matched route 2 (2)' });
  });
});

describe('handoverStep', () => {
  it('describes the pause in a test and pauses nothing', async () => {
    const result = await handoverStep(ctx('handover', { hours: 6 }, { live: false }));
    expect(result).toEqual({
      handle: 'next',
      status: 'OK',
      detail: 'Would pause the bots with this contact for 6 h (test — nothing paused)',
    });
    expect(mockPause).not.toHaveBeenCalled();
  });

  it('pauses every bot on the run’s number with this contact, with the flow and note as reason', async () => {
    const until = new Date('2026-12-05T18:00:00.000Z');
    mockPause.mockResolvedValueOnce(until);
    const result = await handoverStep(
      ctx('handover', { hours: '3', note: 'Asked for {{contact.name}}’s manager' }, { run: run({ provider: 'OPENWA', account_key: 'acc-2' }) })
    );
    expect(mockPause).toHaveBeenCalledWith(
      { provider: 'OPENWA', account_key: 'acc-2', contact_key: '919876543210' },
      3,
      'Front desk: Asked for Asha’s manager'
    );
    expect(result).toEqual({
      handle: 'next',
      status: 'OK',
      detail: 'Handed to a person — bots quiet here until 2026-12-05T18:00:00.000Z',
    });
  });

  it('uses a default note when none is written', async () => {
    mockPause.mockResolvedValueOnce(new Date('2026-12-05T18:00:00.000Z'));
    await handoverStep(ctx('handover', { hours: 2, note: '  ' }));
    expect(mockPause).toHaveBeenCalledWith(expect.objectContaining({ provider: 'AISENSY', account_key: 'default' }), 2, 'Front desk: Handed to a person');
  });

  it.each([
    [undefined, DEFAULT_TAKEOVER_HOURS],
    ['abc', DEFAULT_TAKEOVER_HOURS],
    [0, DEFAULT_TAKEOVER_HOURS],
    [0.5, DEFAULT_TAKEOVER_HOURS],
    [Number.POSITIVE_INFINITY, DEFAULT_TAKEOVER_HOURS],
    [1, 1],
    [2.6, 3],
    [MAX_TAKEOVER_HOURS, MAX_TAKEOVER_HOURS],
    [MAX_TAKEOVER_HOURS + 50, MAX_TAKEOVER_HOURS],
  ])('pauses for hours=%p as %p h', async (hours, expected) => {
    const result = await handoverStep(ctx('handover', { hours }, { live: false }));
    expect(result.detail).toBe(`Would pause the bots with this contact for ${expected} h (test — nothing paused)`);
  });
});
