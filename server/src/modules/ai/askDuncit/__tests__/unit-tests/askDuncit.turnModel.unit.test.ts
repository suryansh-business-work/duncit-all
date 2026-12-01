/**
 * The model a turn runs on, decided before anything is spent or stored: the
 * role's own, else the setting's, else the Tech portal default — and a file is
 * refused before the message is saved when that model cannot read it.
 */
jest.mock('@services/openai/openai.client', () => ({ resolveConfig: jest.fn() }));
jest.mock('../../turn/askDuncit.context', () => ({ buildTurnContext: jest.fn(), unavailableReason: jest.fn() }));
jest.mock('../../turn/askDuncit.finish', () => ({ finishTurn: jest.fn() }));
jest.mock('../../turn/askDuncit.stream', () => ({ emitToUser: jest.fn() }));
jest.mock('../../quota/askDuncit.quota', () => ({ askDuncitQuota: { admit: jest.fn() } }));
jest.mock('../../audit/askDuncitAudit.service', () => ({ recordAudit: jest.fn() }));
jest.mock('../../files/askDuncit.files', () => ({ prepareAttachments: jest.fn() }));
jest.mock('../../users/askDuncitUser.service', () => ({ askDuncitUsers: { noteUse: jest.fn(), noteAttack: jest.fn() } }));
jest.mock('../../conversation/askDuncitConversation.model', () => ({ AskDuncitConversationModel: { create: jest.fn(), updateOne: jest.fn() } }));
jest.mock('../../conversation/askDuncitMessage.model', () => ({ AskDuncitMessageModel: { create: jest.fn() } }));

import { resolveConfig } from '@services/openai/openai.client';
import { AskDuncitConversationModel } from '../../conversation/askDuncitConversation.model';
import { AskDuncitMessageModel } from '../../conversation/askDuncitMessage.model';
import { prepareAttachments } from '../../files/askDuncit.files';
import { buildTurnContext } from '../../turn/askDuncit.context';
import { DEFAULT_GUARD } from '../../settings/askDuncitSettings.defaults';
import { finishTurn } from '../../turn/askDuncit.finish';
import { startTurn, type StartTurnInput } from '../../turn/askDuncit.turn';

const resolve = resolveConfig as unknown as jest.Mock;
const context = buildTurnContext as unknown as jest.Mock;
const finish = finishTurn as unknown as jest.Mock;
const create = AskDuncitMessageModel.create as unknown as jest.Mock;

const ctx = (policyModel: string, defaultModel: string, uploads = true) => ({
  user: { id: 'u1' },
  role: 'MEMBER',
  surface: 'MWEB',
  locale: 'en',
  page: { route: '', entity_type: '', entity_id: '' },
  actor: { user_id: 'u1' },
  flagEnabled: true,
  roleResolution: { escalation: false, requested: 'MEMBER' },
  policy: { model: policyModel },
  settings: { max_input_chars: 100, default_model: defaultModel, features: { uploads }, guard: DEFAULT_GUARD, max_attachments: 2, max_attachment_mb: 5 },
});
const send = (over: Partial<StartTurnInput> = {}) => startTurn({ message: 'Which pods are near me?', ...over } as StartTurnInput);
const file = [{ name: 'a.png', mime: 'image/png', data: 'AA' }] as unknown as StartTurnInput['attachments'];

beforeEach(() => {
  jest.clearAllMocks();
  context.mockResolvedValue(ctx('', ''));
  resolve.mockResolvedValue({ model: 'gpt-6-luna' });
  finish.mockResolvedValue(undefined);
  (prepareAttachments as unknown as jest.Mock).mockResolvedValue({ stored: [{ name: 'a.png' }], parts: [{ type: 'image_url' }], flags: [] });
  (AskDuncitConversationModel.create as unknown as jest.Mock).mockResolvedValue({ toObject: () => ({ _id: 'c1' }) });
  create.mockResolvedValue([{ _id: 'm1' }, { _id: 'm2' }]);
});

it.each([
  ['the role’s own model', 'gpt-6.2-sol', 'gpt-4o', 'gpt-6.2-sol'],
  ['the setting’s model', '', 'gpt-4o', 'gpt-4o'],
  ['none, which follows the Tech portal default', '', '', ''],
])('asks for %s', async (_, policy, setting, pinned) => {
  context.mockResolvedValue(ctx(policy, setting));
  await expect(send()).resolves.toMatchObject({ status: 'STREAMING', conversation_id: 'c1', message_id: 'm2' });
  expect(resolve).toHaveBeenCalledWith(pinned, 'VISION');
  // The turn runs on what the Tech portal answered, not on the raw setting.
  expect(finish).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-6-luna' }));
});

it('takes a file only for a model that reads files', async () => {
  await expect(send({ attachments: file })).resolves.toMatchObject({ status: 'STREAMING' });
  expect(finish.mock.calls[0][0].userContent).toHaveLength(2);

  resolve.mockResolvedValue({ model: 'gpt-3.5-turbo' });
  create.mockClear();
  await expect(send({ attachments: file })).rejects.toThrow('cannot read files');
  context.mockResolvedValue(ctx('', '', false));
  await expect(send({ attachments: file })).rejects.toThrow('Attachments are switched off');
  expect(create).not.toHaveBeenCalled();
});

it('refuses an empty or too long message before choosing a model', async () => {
  await expect(send({ message: '  ' })).rejects.toThrow('Type a message');
  await expect(send({ message: 'x'.repeat(101) })).rejects.toThrow('under 100 characters');
  expect(resolve).not.toHaveBeenCalled();
});
