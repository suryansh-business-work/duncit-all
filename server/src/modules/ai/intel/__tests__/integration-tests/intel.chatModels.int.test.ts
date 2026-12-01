/**
 * The model and effort of an Intel chat, from the picker to the call: what a
 * conversation stores, what the model is called with, and what the console is
 * told it may pick. Only the two calls that reach OpenAI are replaced.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@services/openai/openai.stream', () => ({ openaiChatStream: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('../../connectors/intel.autoConnect', () => ({ ensureBuiltinConnectors: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { openaiChat } from '@services/openai/openai.client';
import { openaiChatStream, type StreamChatRequest } from '@services/openai/openai.stream';
import { OpenAiModelModel, OpenAiModelSettingsModel } from '@modules/ai/openaiModels/openaiModels.model';
import { clearOpenAiModelCache } from '@modules/ai/openaiModels/openaiModels.resolve';
import type { IntelActor } from '../../access/intel.access';
import { buildTurnContext } from '../../chat/intel.context';
import { intelTurns } from '../../chat/intel.stream';
import { startTurn } from '../../chat/intel.turn';
import { IntelConversationModel, IntelMessageModel } from '../../chat/intelChat.models';
import { intelConversations } from '../../chat/intelConversation.service';
import { intelResolvers } from '../../graphql/intel.resolver';
import { qdrant } from '../../index/qdrant.client';

const stream = openaiChatStream as unknown as jest.Mock;
const titleCall = openaiChat as unknown as jest.Mock;
const env = getRuntimeEnvValue as unknown as jest.Mock;
const ME = new Types.ObjectId().toString();
const actor = { user: { id: ME, roles: ['INTEL_MANAGER'], email: '', assigned_city: null, assigned_zones: [] }, level: 'ADMIN' } as unknown as IntelActor;

const model = (model_id: string, over: Record<string, unknown> = {}) => ({ model_id, kinds: ['CHAT', 'VISION'], enabled: true, available: true, output_per_1m: 10, input_per_1m: 2, ...over });

/** Wait for the answer that is written after startTurn returned. */
async function answered(messageId: string) {
  for (let i = 0; i < 200 && intelTurns.isRunning(messageId); i += 1) await new Promise((done) => setTimeout(done, 25));
  return IntelMessageModel.findById(messageId).lean();
}
const called = (n = 0) => stream.mock.calls[n][0] as StreamChatRequest;

beforeAll(async () => {
  await Promise.all([OpenAiModelModel.init(), OpenAiModelSettingsModel.init(), IntelConversationModel.init(), IntelMessageModel.init()]);
}, 60_000);

beforeEach(async () => {
  env.mockImplementation(async (key: string) => (key === 'OPENAI_API_KEY' ? 'sk-test' : ''));
  stream.mockReset().mockImplementation(async (req: StreamChatRequest) => {
    req.onDelta?.('Two pods.');
    return { ok: true, content: 'Two pods.', toolCalls: [], finishReason: 'completed', model: req.model, usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 } };
  });
  titleCall.mockReset().mockResolvedValue({ ok: true, content: '"Pods this week."', model: 'gpt-4o-mini', usage: {} });
  await OpenAiModelModel.create([model('gpt-4o'), model('gpt-6.2-sol', { kinds: ['CHAT', 'VISION', 'REASONING'], reasoning: true, efforts: ['low', 'high'] }), model('text-embedding-3-small', { kinds: ['EMBEDDING'] })]);
  await OpenAiModelSettingsModel.create({ key: 'default', defaults: { VISION: 'gpt-4o', CHAT: 'gpt-4o', REASONING: 'gpt-6.2-sol' } });
  clearOpenAiModelCache();
});

describe('a turn', () => {
  it('runs on the model and effort picked, and names the chat on the title model', async () => {
    const ids = await startTurn(actor, { message: 'How many pods?', model: 'gpt-6.2-sol', effort: 'high' });
    expect(await answered(ids.assistant_message_id)).toMatchObject({ status: 'COMPLETE', content: 'Two pods.', model: 'gpt-6.2-sol' });
    expect(called()).toMatchObject({ task: 'intel.chat', model: 'gpt-6.2-sol', effort: 'high' });
    expect(await intelConversations.get(ME, ids.conversation_id)).toMatchObject({ model: 'gpt-6.2-sol', effort: 'high', title: 'Pods this week' });
    // No model of its own: the title follows the Tech portal default.
    expect(titleCall).toHaveBeenCalledWith(expect.objectContaining({ task: 'intel.title', model: '' }));
  });

  it('runs on the default with the model’s own effort when neither is picked, or what was picked is not offered', async () => {
    const ids = await startTurn(actor, { message: 'Hello', model: 'gpt-closed', effort: 'ultra' });
    await answered(ids.assistant_message_id);
    expect(called().model).toBe('gpt-4o');
    expect(called().effort).toBeUndefined();
    const second = await startTurn(actor, { message: 'And again' });
    await answered(second.assistant_message_id);
    expect(called(1)).toMatchObject({ model: 'gpt-4o' });
  });

  it('keeps a conversation’s model and effort until they are changed', async () => {
    const first = await startTurn(actor, { message: 'One', model: 'gpt-6.2-sol', effort: 'low' });
    await answered(first.assistant_message_id);
    const again = await startTurn(actor, { conversation_id: first.conversation_id, message: 'Two' });
    await answered(again.assistant_message_id);
    expect(called(1)).toMatchObject({ model: 'gpt-6.2-sol', effort: 'low' });
    const changed = await startTurn(actor, { conversation_id: first.conversation_id, message: 'Three', model: 'gpt-4o', effort: '' });
    await answered(changed.assistant_message_id);
    expect(called(2).model).toBe('gpt-4o');
    expect(called(2).effort).toBeUndefined();
  });

  it('opens a conversation from before efforts could be chosen', async () => {
    const { insertedId } = await IntelConversationModel.collection.insertOne({ owner_id: new Types.ObjectId(ME), title: 'Old', model: 'gpt-4o', environment: 'STAGING', sources: [], deleted_at: null, message_count: 4 } as never);
    expect(await intelConversations.get(ME, String(insertedId))).toMatchObject({ effort: '' });
    const old = await intelConversations.own(ME, String(insertedId));
    expect(await buildTurnContext(actor, old, new Types.ObjectId().toString())).toMatchObject({ effort: '', model: 'gpt-4o' });
    expect(await intelConversations.update(ME, String(insertedId), { effort: 'low' })).toMatchObject({ effort: 'low' });
    expect(await intelConversations.update(ME, String(insertedId), { effort: 'nonsense' })).toMatchObject({ effort: '' });
    expect(await intelConversations.update(ME, String(insertedId), { title: 'Kept' })).toMatchObject({ effort: '', title: 'Kept' });
  });
});

describe('intelBootstrap', () => {
  const boot = (role = 'INTEL_USER') => intelResolvers.Query.intelBootstrap(null, {}, makeContext({ id: ME, roles: [role] }));

  it('offers the switched-on chat models with their price and efforts, the default and the deep-think model', async () => {
    const out = await boot();
    expect(out.default_model).toBe('gpt-4o');
    expect(out.deep_think_model).toBe('gpt-6.2-sol');
    expect(out.models.map((m) => m.id).sort((a, b) => a.localeCompare(b))).toEqual(['gpt-4o', 'gpt-6.2-sol']);
    expect(out.models.find((m) => m.id === 'gpt-6.2-sol')?.details).toMatchObject({ efforts: ['low', 'high'], output_per_1m: 10 });
    expect(out.sources.find((s) => s.source === 'OPENAI')).toMatchObject({ state: 'CONNECTED', indexed: 2 });
    expect(out.me).toMatchObject({ level: 'EMPLOYEE', can_admin: false, can_super: false });
  });

  it('shows the index as connected only when it answers', async () => {
    process.env.QDRANT_URL = 'http://qdrant.test';
    const probe = jest.spyOn(qdrant, 'probe').mockResolvedValue({ ok: true, error: '' } as never);
    expect((await boot()).sources.find((s) => s.source === 'QDRANT')).toMatchObject({ state: 'CONNECTED', detail: 'vector_index' });
    probe.mockResolvedValue({ ok: false, error: 'refused' } as never);
    expect((await boot()).sources.find((s) => s.source === 'QDRANT')).toMatchObject({ state: 'ERROR', detail: 'unreachable' });
    probe.mockRestore();
    delete process.env.QDRANT_URL;
  });

  it('says so when there is no key, nothing to think with and no details', async () => {
    env.mockResolvedValue('');
    await OpenAiModelModel.deleteMany({});
    clearOpenAiModelCache();
    const out = await boot('INTEL_MANAGER');
    expect(out).toMatchObject({ default_model: 'gpt-4o', deep_think_model: null, models: [{ id: 'gpt-4o', details: null }] });
    expect(out.sources.find((s) => s.source === 'OPENAI')).toMatchObject({ state: 'DISCONNECTED', indexed: 1 });
    expect(out.me.can_admin).toBe(true);
  });

  it('is refused to somebody without Intel', async () => {
    await expect(boot('USER')).rejects.toThrow(/Duncit Intel/);
  });
});
