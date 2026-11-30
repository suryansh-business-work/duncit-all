/**
 * The Chats tab: which social chats belong to a CRM lead, a WhatsApp lead or a
 * user, against a real database. Matched by handle, by a phone or email
 * written in the chat, or through the Marketing lead; never by name. Who may
 * read whose is checked on the server.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { MarketingLeadModel } from '../../../leads/marketingLead.model';
import { chatHistory, type ChatSubject } from '../../social.chat.match';
import { socialChatResolvers } from '../../social.chat.resolver';
import { SocialConversationModel, SocialMessageModel } from '../../social.conversation.model';
import { SocialAccountModel } from '../../social.model';

const crm = makeContext({ roles: ['CRM_MANAGER'] });
const admin = makeContext({ roles: ['SUPER_ADMIN'] });
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const history = (subject: ChatSubject, id: unknown, ctx = crm) => socialChatResolvers.Query.socialChatHistory(undefined, { subject, id: String(id) }, ctx);
const thread = (subject: ChatSubject, id: unknown, conversationId: unknown, ctx = crm) =>
  socialChatResolvers.Query.socialChatHistoryThread(undefined, { subject, id: String(id), conversation_id: String(conversationId) }, ctx);

let minute = 0;
const chat = (over: Record<string, unknown> = {}, participant: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: new Types.ObjectId().toHexString(),
    platform: 'INSTAGRAM',
    last_message_at: new Date(Date.now() - (minute += 1) * 60_000),
    last_message_text: 'Hi',
    ...over,
    participant: { external_id: new Types.ObjectId().toHexString(), ...participant },
  });
const host = (over: Record<string, unknown> = {}) => LEAD_MODELS.HOST_LEAD.create({ host_name: 'Asha', ...over });
const matches = async (subject: ChatSubject, id: unknown, ctx = crm) => (await history(subject, id, ctx)).map((one) => [one.conversation_id, one.matched_on]);

describe('a CRM lead’s chats', () => {
  it('are matched by handle (whatever its case), phone, email and Marketing lead, latest first, saying on what', async () => {
    const account = await SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: 'ig', name: '', handle: 'duncit', scopes: [] });
    const marketing = await MarketingLeadModel.create({ name: 'Asha', source: 'MANUAL', phone_keys: ['9876543210'] });
    const byHandle = await chat(
      { account_id: String(account._id), chat_score: 88, chat_label: 'HOT_LEAD', chat_score_reason: 'Wants to host', contact_phones: ['9876543210'] },
      { username: 'Asha.K', name: 'Asha', avatar_url: 'https://cdn/a.jpg' }
    );
    const byEmail = await chat({ contact_emails: ['asha@duncit.com'], last_message_at: null });
    const byLead = await chat({ marketing_lead_id: marketing._id }, { username: 'someone' });
    const onX = await chat({ platform: 'X' }, { username: 'ashax' });
    await chat({ platform: 'X' }, { username: 'asha.k', name: 'Asha' });
    const lead = await host({
      instagram_link: 'https://instagram.com/asha.k',
      social_links: [{ name: 'X', url: 'https://x.com/ashax' }, { name: 'Site', url: 'https://asha.example' }],
      contacts: [{ mobile_number: '+91 98765 43210', whatsapp_number: '12345', email: 'Asha@Duncit.com' }],
    });

    expect(await matches('HOST_LEAD', lead._id)).toEqual([
      [String(byHandle._id), ['HANDLE', 'PHONE']],
      [String(byLead._id), ['MARKETING_LEAD']],
      [String(onX._id), ['HANDLE']],
      [String(byEmail._id), ['EMAIL']],
    ]);
    const [first, second] = await history('HOST_LEAD', lead._id);
    expect(first).toMatchObject({
      platform: 'INSTAGRAM',
      account_name: 'duncit',
      participant: { username: 'Asha.K', name: 'Asha', avatar_url: 'https://cdn/a.jpg' },
      last_message_text: 'Hi',
      last_message_at: expect.any(String),
      status: 'OPEN',
      chat_score: 88,
      chat_label: 'HOT_LEAD',
      chat_score_reason: 'Wants to host',
    });
    expect(second).toMatchObject({ account_name: '', chat_score: null, chat_label: null });
  });

  it('take a bare Instagram handle, a creator’s own handle when it is Instagram, and their profile links', async () => {
    const own = await chat({}, { username: 'cafe.in' });
    const links = await chat({ platform: 'X' }, { username: 'cafein' });
    const venue = await LEAD_MODELS.VENUE_LEAD.create({ venue_name: 'Cafe', city: 'Bengaluru', full_address: 'HSR', instagram_link: '@Cafe.In' });
    expect(await matches('VENUE_LEAD', venue._id)).toEqual([[String(own._id), ['HANDLE']]]);
    const creator = await LEAD_MODELS.CREATOR_LEAD.create({ creator_name: 'Cafe', handle: '@cafe.in', primary_platform: 'Instagram', profile_links: ['https://x.com/cafein'] });
    expect(await matches('CREATOR_LEAD', creator._id)).toEqual([
      [String(own._id), ['HANDLE']],
      [String(links._id), ['HANDLE']],
    ]);
    const tuber = await LEAD_MODELS.CREATOR_LEAD.create({ creator_name: 'Cafe', handle: 'cafe.in', primary_platform: 'YouTube' });
    expect(await matches('CREATOR_LEAD', tuber._id)).toEqual([]);
    const nobody = await LEAD_MODELS.CREATOR_LEAD.create({ creator_name: 'cafe.in', primary_platform: 'Instagram' });
    expect(await matches('CREATOR_LEAD', nobody._id)).toEqual([]);
    const typed = await host({ instagram_link: 'ask me' });
    expect(await matches('HOST_LEAD', typed._id)).toEqual([]);
  });

  it('never come from a shared name', async () => {
    await chat({}, { name: 'Asha Kumari', username: 'other' });
    expect(await matches('HOST_LEAD', (await host({ host_name: 'Asha Kumari' }))._id)).toEqual([]);
  });

  it('match on a handle the Marketing pipeline knows', async () => {
    const marketing = await MarketingLeadModel.create({ name: 'Asha', source: 'INSTAGRAM', instagram_handle: 'asha.k', email_keys: ['asha@duncit.com'] });
    const linked = await chat({ marketing_lead_id: marketing._id });
    expect(await matches('HOST_LEAD', (await host({ instagram_link: 'instagram.com/asha.k' }))._id)).toEqual([[String(linked._id), ['MARKETING_LEAD']]]);
    expect(await matches('HOST_LEAD', (await host({ contacts: [{ email: 'asha@duncit.com' }] }))._id)).toEqual([[String(linked._id), ['MARKETING_LEAD']]]);
  });

  it('are read for a lead and a chat stored before these fields existed', async () => {
    const lead = await host({ instagram_link: 'instagram.com/asha.k' });
    await LEAD_MODELS.HOST_LEAD.collection.updateOne({ _id: lead._id }, { $unset: { contacts: 1, social_links: 1 } });
    const own = await chat({}, { username: 'asha.k' });
    await SocialConversationModel.collection.updateOne({ _id: own._id }, { $unset: { contact_phones: 1, contact_emails: 1, chat_score_reason: 1 } });
    expect(await history('HOST_LEAD', lead._id)).toEqual([expect.objectContaining({ conversation_id: String(own._id), matched_on: ['HANDLE'], chat_score_reason: '' })]);
    await LEAD_MODELS.HOST_LEAD.collection.updateOne({ _id: lead._id }, { $unset: { instagram_link: 1 } });
    expect(await matches('HOST_LEAD', lead._id)).toEqual([]);
    const creator = await LEAD_MODELS.CREATOR_LEAD.create({ creator_name: 'Asha', primary_platform: 'Instagram' });
    await LEAD_MODELS.CREATOR_LEAD.collection.updateOne({ _id: creator._id }, { $unset: { handle: 1 } });
    expect(await matches('CREATOR_LEAD', creator._id)).toEqual([]);
  });

  it('are refused for an unknown lead, and to anyone outside the CRM', async () => {
    await expect(history('HOST_LEAD', new Types.ObjectId())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(history('HOST_LEAD', 'nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(history('WA_LEAD', new Types.ObjectId())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(history('HOST_LEAD', new Types.ObjectId(), makeContext({ roles: ['MARKETING_EDITOR'] }))).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(thread('HOST_LEAD', new Types.ObjectId(), new Types.ObjectId(), makeContext({ roles: ['USER'] }))).rejects.toEqual(refusal('FORBIDDEN'));
  });
});

describe('a WhatsApp lead’s chats', () => {
  it('are matched on its number', async () => {
    const own = await chat({ contact_phones: ['9876543210'] });
    const lead = await WaUserLeadModel.create({ phone: '919876543210' });
    expect(await matches('WA_LEAD', lead._id)).toEqual([[String(own._id), ['PHONE']]]);
  });
});

describe('a user’s chats', () => {
  const user = (over: Record<string, unknown> = {}) =>
    UserModel.create({
      auth: { email: 'asha@duncit.com', phone: { number: '9876543210', extension: '+91' } },
      profile: { first_name: 'Asha', last_name: 'K', city: 'Bengaluru' },
      ...over,
    });

  it('are matched on their email, phone and profile links', async () => {
    const byEmail = await chat({ contact_emails: ['asha@duncit.com'] });
    const byPhone = await chat({ contact_phones: ['9876543210'] });
    const byLink = await chat({ platform: 'X' }, { username: 'ashax' });
    const someone = await user({ profile_links: [{ label: 'X', url: 'https://x.com/ashax' }] });
    expect(await matches('USER', someone._id, admin)).toEqual([
      [String(byEmail._id), ['EMAIL']],
      [String(byPhone._id), ['PHONE']],
      [String(byLink._id), ['HANDLE']],
    ]);
  });

  it('are read for a user from before profile links, and refused for nobody', async () => {
    const someone = await user();
    await UserModel.collection.updateOne({ _id: someone._id }, { $unset: { profile_links: 1 } });
    const own = await chat({ contact_phones: ['9876543210'] });
    expect(await matches('USER', someone._id, admin)).toEqual([[String(own._id), ['PHONE']]]);
    const phoneOnly = await user({ auth: { phone: { number: '9000000000', extension: '+91' } } });
    expect(await matches('USER', phoneOnly._id, admin)).toEqual([]);
    await expect(chatHistory('USER', new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('are none for a user with nothing to match on, and refused for nobody, another place and the CRM', async () => {
    await chat();
    const bare = await user({ auth: { email: 'x@duncit.com' } });
    expect(await matches('USER', bare._id, admin)).toEqual([]);
    await expect(history('USER', new Types.ObjectId(), admin)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(history('USER', bare._id, crm)).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(history('USER', bare._id, makeContext({ roles: ['CITY_ADMIN'], assigned_city: 'Pune' }))).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(history('USER', bare._id, makeContext({ roles: ['CITY_ADMIN'], assigned_city: 'Bengaluru' }))).resolves.toEqual([]);
  });
});

describe('one chat’s messages', () => {
  it('are read oldest first, for the person’s own chat only', async () => {
    const own = await chat({ contact_phones: ['9876543210'] });
    const others = await chat({ contact_phones: ['9000000000'] });
    const start = Date.now();
    const at = (ms: number) => ({ conversation_id: String(own._id), account_id: 'a', sent_at: new Date(start + ms) });
    await SocialMessageModel.create({ ...at(1), direction: 'OUT', text: 'Hello', status: 'SENT' });
    await SocialMessageModel.create({ ...at(0), direction: 'IN', text: 'Hi', status: 'RECEIVED' });
    const lead = await host({ contacts: [{ mobile_number: '9876543210' }] });
    expect((await thread('HOST_LEAD', lead._id, own._id)).map((message) => [message.direction, message.text])).toEqual([['IN', 'Hi'], ['OUT', 'Hello']]);
    await expect(thread('HOST_LEAD', lead._id, others._id)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(thread('HOST_LEAD', lead._id, 'nope')).rejects.toEqual(refusal('NOT_FOUND'));
  });
});
