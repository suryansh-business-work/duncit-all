/** A stored comment or direct message starts the workflows that listen for it: once, and never one of our own. */
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/ai/workflow/services/events.service', () => ({ startOnEvent: jest.fn() }));
jest.mock('../../../campaigns/whatsapp/whatsapp.limit', () => ({ storeLimitWebhook: jest.fn() }));
jest.mock('../../social.webhook.parse', () => ({ parseMetaWebhook: jest.fn() }));
jest.mock('../../social.autoReply', () => ({ autoReplyToComment: jest.fn(), autoReplyToDm: jest.fn() }));
jest.mock('../../social.dm.ingest', () => ({ recordDm: jest.fn(), linkDmToLeads: jest.fn() }));
jest.mock('../../social.settings', () => ({ loadSocialSettings: jest.fn() }));
jest.mock('../../social.comment.settings', () => ({ loadCommentSettings: jest.fn() }));

import { startOnEvent } from '@modules/ai/workflow/services/events.service';
import { autoReplyToComment, autoReplyToDm } from '../../social.autoReply';
import { loadCommentSettings } from '../../social.comment.settings';
import { recordDm } from '../../social.dm.ingest';
import { SocialAccountModel, SocialCommentModel, SocialPostModel } from '../../social.model';
import { loadSocialSettings } from '../../social.settings';
import { parseMetaWebhook } from '../../social.webhook.parse';
import { processMetaWebhookOutcome } from '../../social.webhook.process';

const AT = new Date('2026-12-27T10:00:00Z');
const dm = { kind: 'DM', platform: 'INSTAGRAM', account_external_id: 'x', participant_id: 'p1', direction: 'IN', external_id: 'mid1', text: 'Price?', attachments: [], sent_at: AT };
const comment = { kind: 'COMMENT', platform: 'FACEBOOK', account_external_id: 'x', external_id: 'c1', post_external_id: 'post1', text: 'Nice', author_id: 'p2', author_name: 'Asha', author_handle: 'asha', published_at: AT };
const answers = (value: unknown) => ({ select: () => ({ lean: async () => value }), lean: async () => value }) as never;
const deliver = (...events: object[]) => {
  jest.mocked(parseMetaWebhook).mockReturnValue(events as never);
  return processMetaWebhookOutcome({});
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(SocialAccountModel, 'findOne').mockReturnValue(answers({ _id: 'acc1', platform: 'INSTAGRAM' }));
  jest.spyOn(SocialPostModel, 'findOneAndUpdate').mockReturnValue(answers({ _id: 'p', permalink: '' }));
  jest.spyOn(SocialCommentModel, 'updateOne').mockResolvedValue({ upsertedCount: 1, upsertedId: 'duncit1' } as never);
  jest.mocked(recordDm).mockResolvedValue({ duplicate: false, created: false, conversation_id: 'chat1' } as never);
  jest.mocked(autoReplyToComment).mockResolvedValue(undefined as never);
  jest.mocked(autoReplyToDm).mockResolvedValue(undefined as never);
  jest.mocked(loadSocialSettings).mockResolvedValue({ auto_triage: false } as never);
  jest.mocked(loadCommentSettings).mockResolvedValue({ enabled: false } as never);
});
afterEach(() => jest.restoreAllMocks());

it('a direct message starts them with the chat to answer in', async () => {
  expect(await deliver(dm)).toMatchObject({ stored: 1 });
  expect(startOnEvent).toHaveBeenCalledWith({ source: 'SOCIAL_DM', id: 'mid1', account_id: 'acc1', chat_id: 'chat1', platform: 'INSTAGRAM', author_id: 'p1', author_name: '', text: 'Price?', at: AT.toISOString() });
});

it('a comment starts them with the comment to answer, by its name or its handle', async () => {
  await deliver(comment, { ...comment, author_name: '' });
  expect(startOnEvent).toHaveBeenNthCalledWith(1, { source: 'SOCIAL_COMMENT', id: 'duncit1', account_id: 'acc1', chat_id: '', platform: 'FACEBOOK', author_id: 'p2', author_name: 'Asha', text: 'Nice', at: AT.toISOString() });
  expect(startOnEvent).toHaveBeenNthCalledWith(2, expect.objectContaining({ author_name: 'asha' }));
});

it('our own message coming back, and a delivery sent twice, start nothing', async () => {
  expect(await deliver({ ...dm, direction: 'OUT' })).toMatchObject({ echoes: 1 });
  jest.mocked(recordDm).mockResolvedValue({ duplicate: true } as never);
  jest.mocked(SocialCommentModel.updateOne).mockResolvedValue({ upsertedCount: 0 } as never);
  expect(await deliver(dm, comment)).toMatchObject({ duplicates: 2 });
  expect(startOnEvent).not.toHaveBeenCalled();
});
