import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { AutomationFlowModel, type AutomationFlowStatus, type IAutomationFlow, type WhatsappProvider } from '../../automation.model';
import { setBotNumbers } from '../../bot/bot.control';

const trigger = { id: 't', kind: 'trigger', x: 0, y: 0, data: { trigger: 'INBOUND_MESSAGE' } };

async function makeBot(over: { provider?: WhatsappProvider; numbers?: string[]; status?: AutomationFlowStatus; channel?: 'WHATSAPP' | 'EMAIL' } = {}): Promise<IAutomationFlow> {
  return AutomationFlowModel.create({ name: 'Support bot', channel: 'WHATSAPP', provider: 'OPENWA', numbers: ['acc1'], status: 'ACTIVE', nodes: [trigger], ...over });
}

async function errorOf(promise: Promise<unknown>): Promise<GraphQLError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(GraphQLError);
  return error as GraphQLError;
}

beforeEach(async () => {
  await WaConnectionModel.insertMany([{ key: 'acc1' }, { key: 'acc2' }]);
});

describe('setBotNumbers', () => {
  it('refuses an id that is not an id, and one that is not a bot', async () => {
    const malformed = await errorOf(setBotNumbers('not-an-id', ['acc1'], 'asha'));
    expect(malformed.extensions.code).toBe('NOT_FOUND');
    expect(malformed.message).toBe('Bot not found');

    const missing = await errorOf(setBotNumbers(String(new Types.ObjectId()), ['acc1'], 'asha'));
    expect(missing.extensions.code).toBe('NOT_FOUND');
  });

  it('refuses an email flow', async () => {
    const flow = await makeBot({ channel: 'EMAIL' });
    const error = await errorOf(setBotNumbers(String(flow._id), ['acc1'], 'asha'));
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    expect(error.message).toBe('Only a WhatsApp bot runs on numbers');
  });

  it('switches the bot on for exactly the numbers given and keeps an active bot active', async () => {
    const flow = await makeBot();

    const saved = await setBotNumbers(String(flow._id), ['acc2', 'acc1', 'acc2'], 'asha@duncit.com');

    expect(saved.numbers).toEqual(['acc2', 'acc1']);
    expect(saved.status).toBe('ACTIVE');
    const stored = await AutomationFlowModel.findById(flow._id).lean<IAutomationFlow>();
    expect(stored?.numbers).toEqual(['acc2', 'acc1']);
    expect(stored?.updated_by).toBe('asha@duncit.com');
  });

  it('refuses a number that is not linked and changes nothing', async () => {
    const flow = await makeBot();
    const error = await errorOf(setBotNumbers(String(flow._id), ['acc9'], 'asha'));
    expect(error.extensions.code).toBe('BAD_USER_INPUT');
    expect((await AutomationFlowModel.findById(flow._id).lean<IAutomationFlow>())?.numbers).toEqual(['acc1']);
  });

  it('pauses an active OpenWA bot left on no number', async () => {
    const flow = await makeBot();
    const saved = await setBotNumbers(String(flow._id), [], 'asha');
    expect(saved.numbers).toEqual([]);
    expect(saved.status).toBe('PAUSED');
  });

  it('leaves a draft a draft when it is switched off everywhere', async () => {
    const flow = await makeBot({ status: 'DRAFT' });
    const saved = await setBotNumbers(String(flow._id), [], 'asha');
    expect(saved.status).toBe('DRAFT');
  });

  it('keeps an active AiSensy bot active on no number: it answers on the main number', async () => {
    const flow = await makeBot({ provider: 'AISENSY', numbers: ['default'] });
    const saved = await setBotNumbers(String(flow._id), [], 'asha');
    expect(saved.status).toBe('ACTIVE');
  });
});
