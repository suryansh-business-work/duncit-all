/**
 * Whose lead a chat is, against a real database: the leads offered for it, the
 * mapping by a person and by itself, what is put on the lead and what never
 * is, who sees which lead, and the lead's own Chats tab. Never by a name.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/crm/leadDuplicate/leadDuplicate.service', () => {
  const actual = jest.requireActual('@modules/crm/leadDuplicate/leadDuplicate.service');
  return { ...actual, findInstagramDuplicates: jest.fn(actual.findInstagramDuplicates) };
});

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { findInstagramDuplicates } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { leadQualityService } from '@modules/crm/leadQuality/leadQuality.service';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { SocialDmAutomationModel, resetDmAutomationCache } from '../../social.automation.settings';
import { mapPendingChats } from '../../social.chat.care';
import { mappedLeads } from '../../social.chat.leadNames';
import { autoMapChat, leadOptions } from '../../social.chat.leads';
import { chatHistory, chatHistoryThread } from '../../social.chat.match';
import { socialChatResolvers } from '../../social.chat.resolver';
import { SocialConversationModel, SocialMessageModel } from '../../social.conversation.model';
import { conversationThread } from '../../social.conversations';
import type { SocialChatLeadType } from '../../social.types';

const manager = makeContext({ roles: ['MARKETING_MANAGER'] });
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const PHONE = '9876543210';
const EMAIL = 'asha@duncit.com';
const PROFILE = 'https://www.instagram.com/asha.k/';
const ago = (ms: number) => new Date(Date.now() - ms);

let seq = 0;
const chat = (over: Record<string, unknown> = {}, participant: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: new Types.ObjectId().toHexString(),
    platform: 'INSTAGRAM',
    last_message_at: new Date(),
    ...over,
    participant: { external_id: `p-${(seq += 1)}`, username: 'Asha.K', name: 'Asha', ...participant },
  });
const host = (over: Record<string, unknown> = {}) => LEAD_MODELS.HOST_LEAD.create({ host_name: 'Asha Host', ...over });
const venue = (over: Record<string, unknown> = {}) => LEAD_MODELS.VENUE_LEAD.create({ venue_name: 'Asha Cafe', city: 'Pune', full_address: 'FC Road', ...over });
const creator = (over: Record<string, unknown> = {}) => LEAD_MODELS.CREATOR_LEAD.create({ creator_name: 'Asha Creates', ...over });
const waLead = (over: Record<string, unknown> = {}) => WaUserLeadModel.create({ phone: `91${PHONE}`, ...over });
const hostNow = (id: unknown) => LEAD_MODELS.HOST_LEAD.findById(id).lean();
const mapOf = async (id: unknown) => (await SocialConversationModel.findById(id).lean())?.lead_map ?? null;

const options = (id: unknown, over: { type?: SocialChatLeadType | null; search?: string | null } = {}, ctx = manager) =>
  socialChatResolvers.Query.socialChatLeadOptions(undefined, { conversation_id: String(id), ...over }, ctx);
const map = (id: unknown, type: string, leadId: unknown, over: { update_social?: boolean | null } = {}, ctx = manager) =>
  socialChatResolvers.Mutation.mapSocialConversation(undefined, { input: { conversation_id: String(id), type: type as SocialChatLeadType, lead_id: String(leadId), ...over } }, ctx);
const unmap = (id: unknown, ctx = manager) => socialChatResolvers.Mutation.unmapSocialConversation(undefined, { id: String(id) }, ctx);

/** The first use of a collection builds its indexes, which a slow machine takes its time over. */
beforeAll(async () => {
  await Promise.all([...Object.values(LEAD_MODELS).map((model) => (model as typeof LEAD_MODELS.HOST_LEAD).init()), WaUserLeadModel.init(), SocialConversationModel.init()]);
}, 60_000);

let rescored: jest.SpyInstance;
beforeEach(() => {
  resetDmAutomationCache();
  rescored = jest.spyOn(leadQualityService, 'refreshAfterSave').mockResolvedValue(undefined);
});
afterEach(() => rescored.mockRestore());

describe('the leads offered for a chat', () => {
  it('are first those that already are this person, each once with every way it matches', async () => {
    const own = await host({ instagram_link: 'https://instagram.com/asha.k?hl=en', city: 'Pune', contacts: [{ name: 'Asha', mobile_number: '+91 98765 43210', email: 'Asha@Duncit.com' }] });
    const byEmail = await venue({ contacts: [{ name: 'Asha', email: EMAIL }] });
    const byPhone = await waLead({ push_name: 'Ash' });
    const other = await host({ host_name: 'Someone else' });
    const conversation = await chat({ contact_phones: [PHONE], contact_emails: [EMAIL] });
    const found = await options(conversation._id);
    expect(found).toHaveLength(4);
    expect(found[0]).toEqual({ type: 'HOST_LEAD', lead_id: String(own._id), name: 'Asha Host', detail: 'Pune', matched_on: expect.arrayContaining(['HANDLE', 'PHONE', 'EMAIL']) });
    expect(found[0].matched_on).toHaveLength(3);
    expect(found).toContainEqual({ type: 'VENUE_LEAD', lead_id: String(byEmail._id), name: 'Asha Cafe', detail: 'Pune', matched_on: ['EMAIL'] });
    expect(found).toContainEqual({ type: 'WA_LEAD', lead_id: String(byPhone._id), name: 'Ash', detail: '…3210', matched_on: ['PHONE'] });
    expect(found.at(-1)).toEqual({ type: 'HOST_LEAD', lead_id: String(other._id), name: 'Someone else', detail: '', matched_on: [] });
  });

  it('are never those with the same name only', async () => {
    await host({ host_name: 'Asha' });
    await waLead({ phone: '919000000000', name: 'Asha' });
    const [first, second] = await options((await chat())._id);
    expect([first.matched_on, second.matched_on]).toEqual([[], []]);
  });

  it('know a handle on Instagram only', async () => {
    await host({ instagram_link: PROFILE });
    expect((await options((await chat({ platform: 'X' }))._id)).map((one) => one.matched_on)).toEqual([[]]);
    expect((await options((await chat({}, { username: '' }))._id)).map((one) => one.matched_on)).toEqual([[]]);
  });

  it('are of the kind asked for', async () => {
    const own = await host({ instagram_link: PROFILE });
    await venue({ instagram_link: PROFILE });
    const wa = await waLead();
    const conversation = await chat({ contact_phones: [PHONE] });
    expect((await options(conversation._id, { type: 'HOST_LEAD' })).map((one) => one.lead_id)).toEqual([String(own._id)]);
    expect((await options(conversation._id, { type: 'WA_LEAD' })).map((one) => one.lead_id)).toEqual([String(wa._id)]);
    expect(await options(conversation._id, { type: 'COMMUNITY_LEAD' })).toEqual([]);
  });

  it('are what was searched for, still saying which of them are this person', async () => {
    const own = await host({ host_name: 'Ravi Runs', instagram_link: PROFILE });
    const wa = await waLead({ phone: '918000011111', name: 'Ravi W' });
    await host({ host_name: 'Meera' });
    await waLead({ phone: '918000022222', name: 'Meera W' });
    const conversation = await chat();
    const found = await options(conversation._id, { search: '  ravi ' });
    expect(found.map((one) => [one.lead_id, one.matched_on])).toEqual([
      [String(own._id), ['HANDLE']],
      [String(wa._id), []],
    ]);
    expect((await options(conversation._id, { type: 'WA_LEAD', search: '22222' })).map((one) => one.name)).toEqual(['Meera W']);
    expect(await options(conversation._id, { search: '.*' })).toEqual([]);
  });

  it('are at most twenty, the newest of those that match nothing', async () => {
    for (let at = 0; at < 22; at += 1) await host({ host_name: `Host ${at}` });
    const own = await venue({ instagram_link: PROFILE });
    const found = await options((await chat())._id);
    expect(found).toHaveLength(20);
    expect(found[0].lead_id).toBe(String(own._id));
    expect(found[1].name).toBe('Host 21');
  });

  it('are refused for a chat that does not exist', async () => {
    await expect(leadOptions('nope', null, '')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(options(new Types.ObjectId())).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('are read from a chat kept before its contacts were', async () => {
    const conversation = await chat({}, { username: '' });
    await SocialConversationModel.collection.updateOne({ _id: conversation._id }, { $unset: { contact_phones: 1, contact_emails: 1 } });
    await expect(options(conversation._id)).resolves.toEqual([]);
  });
});

describe('mapping a chat', () => {
  it('fills the lead’s empty Instagram link, scores the lead again, and says who mapped it', async () => {
    const user = await UserModel.create({ auth: { email: 'meera@duncit.com' }, profile: { first_name: 'Meera', last_name: 'M' } });
    const lead = await host({ profile_photo_url: 'https://cdn/asha.jpg' });
    const conversation = await chat();
    const { thread, social } = await map(conversation._id, 'HOST_LEAD', lead._id, {}, makeContext({ id: String(user._id), roles: ['SUPER_ADMIN'] }));
    expect(social).toBe('ADDED');
    expect(await hostNow(lead._id)).toMatchObject({ instagram_link: 'https://www.instagram.com/Asha.K/', social_links: [] });
    expect(rescored).toHaveBeenCalledWith('HOST_LEAD', String(lead._id), 'UPDATE');
    expect(thread.conversation.mapped_lead).toEqual({
      type: 'HOST_LEAD',
      lead_id: String(lead._id),
      name: 'Asha Host',
      image_url: 'https://cdn/asha.jpg',
      url: expect.stringMatching(new RegExp(`/host-leads/${String(lead._id)}/view$`)),
      auto: false,
      by_name: 'Meera M',
      at: expect.any(String),
    });
    expect(await mapOf(conversation._id)).toMatchObject({ by_user_id: String(user._id), auto: false });
  });

  it('never overwrites what is on the lead: another Instagram, or X, becomes a social link', async () => {
    const lead = await host({ instagram_link: 'https://instagram.com/other' });
    expect((await map((await chat())._id, 'HOST_LEAD', lead._id)).social).toBe('ADDED');
    expect((await map((await chat({ platform: 'X' }, { username: 'asha_x' }))._id, 'HOST_LEAD', lead._id)).social).toBe('ADDED');
    const stored = await hostNow(lead._id);
    expect(stored?.instagram_link).toBe('https://instagram.com/other');
    expect(stored?.social_links.map((link) => [link.name, link.url])).toEqual([
      ['Instagram', 'https://www.instagram.com/Asha.K/'],
      ['X', 'https://x.com/asha_x'],
    ]);
    // An X profile never fills an empty Instagram link.
    const empty = await host();
    await map((await chat({ platform: 'X' }, { username: 'asha_x' }))._id, 'HOST_LEAD', empty._id);
    expect(await hostNow(empty._id)).toMatchObject({ instagram_link: '', social_links: [expect.objectContaining({ url: 'https://x.com/asha_x' })] });
  });

  it('adds a social link when the Instagram link holds nothing but spaces', async () => {
    const lead = await host();
    await LEAD_MODELS.HOST_LEAD.collection.updateOne({ _id: lead._id }, { $set: { instagram_link: '  ' } });
    expect((await map((await chat())._id, 'HOST_LEAD', lead._id)).social).toBe('ADDED');
    expect((await hostNow(lead._id))?.social_links.map((link) => link.url)).toEqual(['https://www.instagram.com/Asha.K/']);
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['its Instagram link, whatever the case', { instagram_link: 'https://instagram.com/ASHA.K/' }, {}],
    ['its Instagram link typed as the handle', { instagram_link: '@asha.k' }, {}],
    ['a social link', { instagram_link: 'instagram.com/other', social_links: [{ name: 'IG', url: PROFILE }] }, {}],
    ['a social link on X', { social_links: [{ name: 'X', url: 'https://twitter.com/asha.k' }] }, { platform: 'X' }],
  ])('changes nothing when the profile is there already: %s', async (_where, over, chatOver) => {
    const lead = await host(over);
    const before = await hostNow(lead._id);
    expect((await map((await chat(chatOver))._id, 'HOST_LEAD', lead._id)).social).toBe('ALREADY_THERE');
    expect(await hostNow(lead._id)).toMatchObject({ instagram_link: before?.instagram_link, social_links: before?.social_links });
    expect(rescored).not.toHaveBeenCalled();
  });

  it('knows a creator by their profile links and their own handle', async () => {
    const byLink = await creator({ profile_links: ['https://x.com/asha.k'] });
    expect((await map((await chat({ platform: 'X' }))._id, 'CREATOR_LEAD', byLink._id)).social).toBe('ALREADY_THERE');
    const byHandle = await creator({ handle: '@asha.k', primary_platform: 'Instagram' });
    expect((await map((await chat())._id, 'CREATOR_LEAD', byHandle._id)).social).toBe('ALREADY_THERE');
  });

  it('puts the same profile on a lead once, however often it is mapped', async () => {
    const lead = await host({ instagram_link: 'instagram.com/other' });
    const conversation = await chat();
    expect((await map(conversation._id, 'HOST_LEAD', lead._id)).social).toBe('ADDED');
    expect((await map(conversation._id, 'HOST_LEAD', lead._id)).social).toBe('ALREADY_THERE');
    expect((await hostNow(lead._id))?.social_links).toHaveLength(1);
  });

  it('puts the profile on the lead once when two people map the chat at the same moment', async () => {
    const lead = await host();
    const conversation = await chat();
    const outcomes = await Promise.all([map(conversation._id, 'HOST_LEAD', lead._id), map(conversation._id, 'HOST_LEAD', lead._id)]);
    expect(outcomes.map(({ social }) => social).sort((a, b) => String(a).localeCompare(String(b)))).toEqual(['ADDED', 'ALREADY_THERE']);
    expect(await hostNow(lead._id)).toMatchObject({ instagram_link: 'https://www.instagram.com/Asha.K/', social_links: [] });
  });

  it('has no profile to add for Messenger or a person without a username, and keeps none on a WhatsApp lead', async () => {
    const lead = await host();
    const wa = await waLead({ name: 'Asha W' });
    expect((await map((await chat({ platform: 'FACEBOOK' }))._id, 'HOST_LEAD', lead._id)).social).toBe('NO_PROFILE');
    expect((await map((await chat({}, { username: '' }))._id, 'HOST_LEAD', lead._id)).social).toBe('NO_PROFILE');
    const { thread, social } = await map((await chat())._id, 'WA_LEAD', wa._id);
    expect(social).toBe('NOT_KEPT');
    expect(thread.conversation.mapped_lead).toMatchObject({ type: 'WA_LEAD', name: 'Asha W', image_url: '', url: expect.stringMatching(new RegExp(`/user-leads/${String(wa._id)}$`)) });
    expect(await hostNow(lead._id)).toMatchObject({ instagram_link: '', social_links: [] });
    expect(rescored).not.toHaveBeenCalled();
  });

  it('is kept with a lead that has as many links as it can, which gets no other', async () => {
    const links = (count: number) => Array.from({ length: count }, (_, at) => ({ name: 'Site', url: `https://site${at}.example` }));
    const full = await host({ instagram_link: 'instagram.com/other', social_links: links(20) });
    const conversation = await chat();
    expect((await map(conversation._id, 'HOST_LEAD', full._id)).social).toBe('FULL');
    expect((await hostNow(full._id))?.social_links).toHaveLength(20);
    expect(await mapOf(conversation._id)).toMatchObject({ type: 'HOST_LEAD' });
    const almost = await host({ instagram_link: 'instagram.com/other', social_links: links(19) });
    expect((await map(conversation._id, 'HOST_LEAD', almost._id)).social).toBe('ADDED');
    expect((await hostNow(almost._id))?.social_links).toHaveLength(20);
  });

  it('leaves the lead alone when asked to, and does not when nothing is said', async () => {
    const lead = await host();
    expect((await map((await chat())._id, 'HOST_LEAD', lead._id, { update_social: false })).social).toBeNull();
    expect((await hostNow(lead._id))?.instagram_link).toBe('');
    expect((await map((await chat())._id, 'HOST_LEAD', lead._id, { update_social: null })).social).toBe('ADDED');
  });

  it('works for every kind of CRM lead', async () => {
    const leads: [SocialChatLeadType, { _id: unknown }, string][] = [
      ['VENUE_LEAD', await venue({ logo_url: 'https://cdn/logo.png' }), 'Asha Cafe'],
      ['ECOMM_LEAD', await LEAD_MODELS.ECOMM_LEAD.create({ seller_name: 'Asha Sells' }), 'Asha Sells'],
      ['CREATOR_LEAD', await creator(), 'Asha Creates'],
      ['COMMUNITY_LEAD', await LEAD_MODELS.COMMUNITY_LEAD.create({ community_name: 'Asha Club' }), 'Asha Club'],
    ];
    for (const [type, lead, name] of leads) {
      const { thread, social } = await map((await chat())._id, type, lead._id);
      expect(social).toBe('ADDED');
      expect(thread.conversation.mapped_lead).toMatchObject({ type, name, image_url: type === 'VENUE_LEAD' ? 'https://cdn/logo.png' : '' });
    }
  });

  it('replaces an earlier mapping', async () => {
    const conversation = await chat();
    const wa = await waLead();
    await map(conversation._id, 'HOST_LEAD', (await host())._id);
    await map(conversation._id, 'WA_LEAD', wa._id);
    expect(await mapOf(conversation._id)).toMatchObject({ type: 'WA_LEAD', id: wa._id });
  });

  it('shows no lead once it is gone', async () => {
    const conversation = await chat();
    const lead = await host();
    await map(conversation._id, 'HOST_LEAD', lead._id);
    await LEAD_MODELS.HOST_LEAD.deleteOne({ _id: lead._id });
    expect((await conversationThread(String(conversation._id))).conversation.mapped_lead).toBeNull();
  });

  it('is refused for a kind, a lead or a chat that does not exist, and changes nothing', async () => {
    const conversation = await chat();
    const lead = await host();
    const missing = new Types.ObjectId();
    await expect(map(conversation._id, 'USER', lead._id)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(map(conversation._id, 'HOST_LEAD', missing)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(map(conversation._id, 'VENUE_LEAD', lead._id)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(map(conversation._id, 'HOST_LEAD', 'nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(map(conversation._id, 'WA_LEAD', missing)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(map(missing, 'HOST_LEAD', lead._id)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(map('nope', 'HOST_LEAD', lead._id)).rejects.toEqual(refusal('NOT_FOUND'));
    expect(await mapOf(conversation._id)).toBeNull();
    expect((await hostNow(lead._id))?.instagram_link).toBe('');
  });

  it('is refused when the lead is deleted while it is mapped, and the chat shows no lead', async () => {
    const conversation = await chat();
    const lead = await host();
    const update = SocialConversationModel.updateOne.bind(SocialConversationModel);
    const racing = jest.spyOn(SocialConversationModel, 'updateOne').mockImplementationOnce(((filter: object, change: object) =>
      LEAD_MODELS.HOST_LEAD.deleteOne({ _id: lead._id }).then(() => update(filter, change))) as never);
    await expect(map(conversation._id, 'HOST_LEAD', lead._id)).rejects.toEqual(refusal('NOT_FOUND'));
    racing.mockRestore();
    expect((await conversationThread(String(conversation._id))).conversation.mapped_lead).toBeNull();
    expect(rescored).not.toHaveBeenCalled();
  });

  it('names a person without a name by their email', async () => {
    const { thread } = await map((await chat())._id, 'HOST_LEAD', (await host())._id, {}, makeContext({ email: 'dee@duncit.com', roles: ['SUPER_ADMIN'] }));
    expect(thread.conversation.mapped_lead?.by_name).toBe('dee@duncit.com');
  });
});

describe('taking a mapping off', () => {
  it('keeps the profile on the lead, and the chat is not matched by itself again', async () => {
    const lead = await host();
    const conversation = await chat();
    await map(conversation._id, 'HOST_LEAD', lead._id);
    expect((await unmap(conversation._id)).conversation.mapped_lead).toBeNull();
    expect((await hostNow(lead._id))?.instagram_link).toBe('https://www.instagram.com/Asha.K/');
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(false);
    await expect(mapPendingChats()).resolves.toBe(0);
    expect(await mapOf(conversation._id)).toBeNull();
    // A person may map it again.
    await map(conversation._id, 'HOST_LEAD', lead._id);
    expect(await SocialConversationModel.findById(conversation._id).lean()).toMatchObject({ lead_map_off: false, lead_map: { type: 'HOST_LEAD' } });
  });

  it('is refused for a chat that does not exist', async () => {
    await expect(unmap('nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(unmap(new Types.ObjectId())).rejects.toEqual(refusal('NOT_FOUND'));
  });
});

describe('a chat mapped by itself', () => {
  it.each<[string, () => Promise<{ _id: unknown }>, Record<string, unknown>, SocialChatLeadType]>([
    ['handle', () => host({ instagram_link: PROFILE }), {}, 'HOST_LEAD'],
    ['phone', () => venue({ contacts: [{ name: 'A', mobile_number: `+91 ${PHONE}` }] }), { contact_phones: [PHONE] }, 'VENUE_LEAD'],
    ['email', () => creator({ contacts: [{ name: 'A', email: EMAIL }] }), { contact_emails: [EMAIL] }, 'CREATOR_LEAD'],
    ['WhatsApp number', () => waLead(), { contact_phones: [PHONE] }, 'WA_LEAD'],
    ['handle and phone of the same lead', () => host({ instagram_link: PROFILE, contacts: [{ name: 'A', mobile_number: PHONE }] }), { contact_phones: [PHONE] }, 'HOST_LEAD'],
  ])('is the one lead its %s is on; the lead itself is left as it is', async (_what, make, over, type) => {
    const lead = await make();
    const conversation = await chat(over);
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(true);
    expect(await mapOf(conversation._id)).toMatchObject({ type, id: lead._id, auto: true, by_user_id: '', by_name: '' });
    expect((await conversationThread(String(conversation._id))).conversation.mapped_lead).toMatchObject({ auto: true, by_name: '' });
    expect(rescored).not.toHaveBeenCalled();
    // Already mapped: nothing more to do.
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(false);
  });

  it('is none when two leads are this person, or none is', async () => {
    const conversation = await chat({ contact_phones: [PHONE] });
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(false);
    await host({ instagram_link: PROFILE });
    await waLead();
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(false);
    expect(await mapOf(conversation._id)).toBeNull();
    await expect(autoMapChat(new Types.ObjectId().toHexString())).resolves.toBe(false);
  });

  it('never replaces what a person mapped meanwhile', async () => {
    const chosen = await venue();
    await host({ instagram_link: PROFILE });
    const conversation = await chat();
    (findInstagramDuplicates as jest.Mock).mockImplementationOnce(async (handle: string) => {
      await SocialConversationModel.updateOne({ _id: conversation._id }, { $set: { lead_map: { type: 'VENUE_LEAD', id: chosen._id, auto: false, at: new Date() } } });
      return jest.requireActual('@modules/crm/leadDuplicate/leadDuplicate.service').findInstagramDuplicates(handle);
    });
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(false);
    expect(await mapOf(conversation._id)).toMatchObject({ type: 'VENUE_LEAD', auto: false });
  });

  it('is none while the team has it off', async () => {
    await SocialDmAutomationModel.updateOne({ key: 'default' }, { $set: { auto_map_leads: false } }, { upsert: true });
    resetDmAutomationCache();
    await host({ instagram_link: PROFILE });
    const conversation = await chat();
    await expect(autoMapChat(String(conversation._id))).resolves.toBe(false);
    await expect(mapPendingChats()).resolves.toBe(0);
    expect(await SocialConversationModel.findById(conversation._id).lean()).toMatchObject({ lead_map: null, lead_checked_at: null });
  });

  it('is looked for once, and again after a new message or a new profile', async () => {
    const conversation = await chat({ last_inbound_at: ago(1000) });
    await expect(mapPendingChats()).resolves.toBe(0);
    const checked = (await SocialConversationModel.findById(conversation._id).lean())?.lead_checked_at;
    expect(checked).toBeInstanceOf(Date);
    await host({ instagram_link: PROFILE });
    await expect(mapPendingChats()).resolves.toBe(0);
    await SocialConversationModel.updateOne({ _id: conversation._id }, { $set: { last_inbound_at: new Date(Date.now() + 1000) } });
    await expect(mapPendingChats()).resolves.toBe(1);

    const second = await chat({ lead_checked_at: ago(1000) }, { profile_checked_at: ago(2000) });
    await expect(mapPendingChats()).resolves.toBe(0);
    await SocialConversationModel.updateOne({ _id: second._id }, { $set: { 'participant.profile_checked_at': new Date() } });
    await expect(mapPendingChats()).resolves.toBe(1);
    expect(await mapOf(second._id)).toMatchObject({ type: 'HOST_LEAD', auto: true });
  });

  it('is looked for twenty chats at a time, the latest first', async () => {
    for (let at = 0; at < 21; at += 1) await chat({ last_message_at: ago(at * 1000) }, { username: `nobody${at}` });
    await mapPendingChats();
    expect((await SocialConversationModel.find({ lead_checked_at: null }).lean()).map((one) => one.participant.username)).toEqual(['nobody20']);
  });
});

describe('who sees and maps leads', () => {
  it('only a seat in both Direct Messages and the CRM', async () => {
    const lead = await host();
    const conversation = await chat();
    for (const role of ['SUPER_ADMIN', 'MARKETING_MANAGER']) {
      const ctx = makeContext({ roles: [role] });
      await expect(options(conversation._id, {}, ctx)).resolves.toHaveLength(1);
      await expect(map(conversation._id, 'HOST_LEAD', lead._id, {}, ctx)).resolves.toBeDefined();
      await expect(unmap(conversation._id, ctx)).resolves.toBeDefined();
    }
    for (const role of ['CITY_ADMIN', 'MARKETING_EDITOR', 'CRM_MANAGER', 'USER']) {
      const ctx = makeContext({ roles: [role] });
      expect(() => options(conversation._id, {}, ctx)).toThrow(refusal('FORBIDDEN'));
      await expect(map(conversation._id, 'HOST_LEAD', lead._id, {}, ctx)).rejects.toEqual(refusal('FORBIDDEN'));
      await expect(unmap(conversation._id, ctx)).rejects.toEqual(refusal('FORBIDDEN'));
    }
    expect(() => options(conversation._id, {}, makeContext(null))).toThrow(refusal('UNAUTHENTICATED'));
    expect(await mapOf(conversation._id)).toBeNull();
  });

  it('others see that a chat is mapped and to what kind of lead, not to whom', () => {
    const lead = { type: 'HOST_LEAD', lead_id: 'h1', name: 'Asha', image_url: 'https://cdn/a.jpg', url: 'https://crm/h1', auto: false, by_name: 'Meera', at: '2026-12-01T00:00:00.000Z' };
    const seen = (roles: string[] | null, mapped: typeof lead | null = lead) =>
      socialChatResolvers.SocialConversation.mapped_lead({ mapped_lead: mapped }, {}, makeContext(roles ? { roles } : null));
    for (const role of ['SUPER_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER']) expect(seen([role])).toEqual(lead);
    const masked = { ...lead, lead_id: null, name: '', image_url: '', url: null };
    for (const roles of [['MARKETING_EDITOR'], ['CITY_ADMIN'], ['USER'], null]) expect(seen(roles)).toEqual(masked);
    expect(seen(['SUPER_ADMIN'], null)).toBeNull();
    expect(socialChatResolvers.SocialConversation.mapped_lead({}, {}, makeContext({ roles: ['SUPER_ADMIN'] }))).toBeNull();
  });

  it('a WhatsApp lead without a name is named by the end of its number', async () => {
    const wa = await waLead();
    const named = await mappedLeads([{ lead_map: { type: 'WA_LEAD', id: wa._id, auto: true, by_user_id: '', by_name: '', at: new Date() } }, { lead_map: null }]);
    expect([...named]).toEqual([[`WA_LEAD:${String(wa._id)}`, { name: '…3210', image_url: '' }]]);
  });
});

describe('the Chats tab of a lead', () => {
  const history = async (subject: SocialChatLeadType, id: unknown) => (await chatHistory(subject, String(id))).map((one) => [one.conversation_id, one.mapped, one.matched_on]);

  it('shows a chat mapped to it, whatever its handle says, and can be read', async () => {
    const lead = await host({ instagram_link: 'instagram.com/other' });
    const both = await chat({ last_message_at: ago(1000) }, { username: 'other' });
    const onlyMapped = await chat({ last_message_at: ago(2000) }, { username: 'someone.else' });
    const matched = await chat({ last_message_at: ago(3000) }, { username: 'OTHER' });
    await chat({}, { username: 'stranger' });
    for (const one of [both, onlyMapped]) await map(one._id, 'HOST_LEAD', lead._id, { update_social: false });
    expect(await history('HOST_LEAD', lead._id)).toEqual([
      [String(both._id), true, ['HANDLE']],
      [String(onlyMapped._id), true, []],
      [String(matched._id), false, ['HANDLE']],
    ]);
    await SocialMessageModel.create({ conversation_id: String(onlyMapped._id), account_id: 'a', direction: 'IN', text: 'Hi', sent_at: new Date(), status: 'RECEIVED' });
    await expect(chatHistoryThread('HOST_LEAD', String(lead._id), String(onlyMapped._id))).resolves.toEqual([expect.objectContaining({ text: 'Hi' })]);
  });

  it('shows a WhatsApp lead’s, and not those of another lead or of another kind with the same id', async () => {
    const wa = await waLead();
    const conversation = await chat({}, { username: '' });
    await map(conversation._id, 'WA_LEAD', wa._id);
    expect(await history('WA_LEAD', wa._id)).toEqual([[String(conversation._id), true, []]]);
    const twin = await LEAD_MODELS.HOST_LEAD.create({ _id: wa._id, host_name: 'Twin' });
    expect(await history('HOST_LEAD', twin._id)).toEqual([]);
    await expect(chatHistoryThread('HOST_LEAD', String(twin._id), String(conversation._id))).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('shows none by mapping for a user, whose chats are matched only', async () => {
    const user = await UserModel.create({ auth: { email: 'asha.user@duncit.com' }, profile: { first_name: 'Asha', last_name: 'K' } });
    const conversation = await chat({ contact_emails: ['asha.user@duncit.com'] });
    await map(conversation._id, 'HOST_LEAD', (await host())._id);
    expect((await chatHistory('USER', String(user._id))).map((one) => [one.conversation_id, one.mapped, one.matched_on])).toEqual([[String(conversation._id), false, ['EMAIL']]]);
  });

  it('shows none for a user with no email, phone or profile, whoever is mapped', async () => {
    const user = await UserModel.create({ auth: { email: 'bare@duncit.com' }, profile: { first_name: 'Asha', last_name: 'K' } });
    await UserModel.collection.updateOne({ _id: user._id }, { $unset: { auth: 1, profile_links: 1 } });
    await map((await chat())._id, 'HOST_LEAD', (await host())._id);
    await expect(chatHistory('USER', String(user._id))).resolves.toEqual([]);
  });
});
