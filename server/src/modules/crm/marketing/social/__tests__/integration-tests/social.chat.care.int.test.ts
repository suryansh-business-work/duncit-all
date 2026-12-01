/**
 * What is done to chats without anyone pressing a button, and where a chat's
 * person is in the Marketing pipeline, against a real database: hot chats put
 * in it, quiet ones marked done, and the CRM record a lead became.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { MarketingLeadModel } from '../../../leads/marketingLead.model';
import { SocialDmAutomationModel, resetDmAutomationCache, type DmAutomation } from '../../social.automation.settings';
import { addHotLeads, closeIdleChats } from '../../social.chat.care';
import { pipelineLeads } from '../../social.chat.pipeline';
import { SocialConversationModel } from '../../social.conversation.model';
import { conversationThread, createLeadFromConversation } from '../../social.conversations';

const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms);

let seq = 0;
const chat = (over: Record<string, unknown> = {}, participant: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: new Types.ObjectId().toHexString(),
    platform: 'INSTAGRAM',
    last_message_at: new Date(),
    ...over,
    participant: { external_id: `p-${(seq += 1)}`, username: 'asha.k', name: 'Asha', ...participant },
  });
const hot = (over: Record<string, unknown> = {}, participant: Record<string, unknown> = {}) => chat({ chat_label: 'HOT_LEAD', ...over }, participant);
const leadOf = async (id: unknown) => (await SocialConversationModel.findById(id).lean())?.marketing_lead_id ?? null;

async function automation(over: Partial<DmAutomation>) {
  await SocialDmAutomationModel.updateOne({ key: 'default' }, { $set: over }, { upsert: true });
  resetDmAutomationCache();
}

/** The first use of a collection builds its indexes, which a slow machine takes its time over. */
beforeAll(() => Promise.all([SocialConversationModel.init(), MarketingLeadModel.init()]), 60_000);

beforeEach(() => resetDmAutomationCache());

describe('addHotLeads', () => {
  it('does nothing until the team asks for it', async () => {
    const conversation = await hot();
    await expect(addHotLeads()).resolves.toBe(0);
    expect(await leadOf(conversation._id)).toBeNull();
    expect(await MarketingLeadModel.countDocuments()).toBe(0);
  });

  it('puts a hot chat’s person in the pipeline once, as the AI', async () => {
    await automation({ auto_lead_from_hot: true });
    const conversation = await hot();
    await chat({ chat_label: 'INTERESTED' }, { username: 'ravi' });
    await chat({}, { username: 'meera' });
    await expect(addHotLeads()).resolves.toBe(1);
    const lead = await MarketingLeadModel.findOne().lean();
    expect(lead).toMatchObject({ name: 'Asha', source: 'INSTAGRAM', instagram_handle: 'asha.k', stage: 'REPLIED', created_by: null });
    expect(lead?.timeline[0]).toMatchObject({ kind: 'CREATED', by_name: 'Duncit AI' });
    expect(String(await leadOf(conversation._id))).toBe(String(lead?._id));
    await expect(addHotLeads()).resolves.toBe(0);
    expect(await MarketingLeadModel.countDocuments()).toBe(1);
  });

  it('matches somebody already there by their handle rather than add them twice', async () => {
    await automation({ auto_lead_from_hot: true });
    const known = await MarketingLeadModel.create({ name: 'Asha Kumari', source: 'MANUAL', instagram_handle: 'asha.k', stage: 'CONTACTED' });
    const conversation = await hot();
    await expect(addHotLeads()).resolves.toBe(1);
    expect(await MarketingLeadModel.countDocuments()).toBe(1);
    expect(String(await leadOf(conversation._id))).toBe(String(known._id));
  });

  it('keeps no handle of a person on another network, and names one without a name by their username', async () => {
    await automation({ auto_lead_from_hot: true });
    await hot({ platform: 'X' }, { name: '', username: 'ravi_x' });
    await hot({ platform: 'FACEBOOK' }, { name: 'Meera', username: '' });
    await expect(addHotLeads()).resolves.toBe(2);
    const leads = await MarketingLeadModel.find().sort({ name: 1 }).lean();
    expect(leads.map((lead) => [lead.name, lead.source, lead.instagram_handle])).toEqual([
      ['Meera', 'MANUAL', ''],
      ['ravi_x', 'MANUAL', ''],
    ]);
  });

  it('leaves out spam, somebody in the pipeline, and a person with no name yet', async () => {
    await automation({ auto_lead_from_hot: true });
    await hot({ status: 'SPAM' });
    await hot({ marketing_lead_id: new Types.ObjectId() });
    const nameless = await hot({}, { name: '', username: '' });
    await expect(addHotLeads()).resolves.toBe(0);
    await SocialConversationModel.updateOne({ _id: nameless._id }, { $set: { 'participant.name': 'Now Known' } });
    await expect(addHotLeads()).resolves.toBe(1);
    expect((await MarketingLeadModel.find().lean()).map((lead) => lead.name)).toEqual(['Now Known']);
  });

  it('takes twenty at a time, the latest first', async () => {
    await automation({ auto_lead_from_hot: true });
    for (let at = 0; at < 21; at += 1) await hot({ last_message_at: ago(at * 1000) }, { username: `user${at}`, name: `User ${at}` });
    await expect(addHotLeads()).resolves.toBe(20);
    expect((await SocialConversationModel.find({ marketing_lead_id: null }).lean()).map((one) => one.participant.username)).toEqual(['user20']);
  });
});

describe('closeIdleChats', () => {
  const statusOf = async (id: unknown) => (await SocialConversationModel.findById(id).lean())?.status;

  it('closes nothing until the team says after how many days', async () => {
    const old = await chat({ status: 'REPLIED', last_message_at: ago(400 * DAY) });
    await expect(closeIdleChats()).resolves.toBe(0);
    expect(await statusOf(old._id)).toBe('REPLIED');
  });

  it('marks the answered chats with nothing new for that long as done, and no other', async () => {
    await automation({ auto_close_days: 3 });
    const idle = await chat({ status: 'REPLIED', last_message_at: ago(3 * DAY + 1000) });
    const recent = await chat({ status: 'REPLIED', last_message_at: ago(3 * DAY - 60_000) });
    const open = await chat({ status: 'OPEN', last_message_at: ago(30 * DAY) });
    const spam = await chat({ status: 'SPAM', last_message_at: ago(30 * DAY) });
    await expect(closeIdleChats()).resolves.toBe(1);
    expect(await Promise.all([idle, recent, open, spam].map((one) => statusOf(one._id)))).toEqual(['DONE', 'REPLIED', 'OPEN', 'SPAM']);
    await expect(closeIdleChats(new Date(Date.now() + DAY))).resolves.toBe(1);
  });
});

describe('where a chat’s person is in the pipeline', () => {
  const shown = async (id: unknown) => (await conversationThread(String(id))).conversation.pipeline_lead;

  it('is nowhere, for a chat in none and one whose lead is gone', async () => {
    expect(await shown((await chat())._id)).toBeNull();
    expect(await shown((await chat({ marketing_lead_id: new Types.ObjectId() }))._id)).toBeNull();
    await expect(pipelineLeads([null, null])).resolves.toEqual(new Map());
  });

  it('is the lead just made from the chat', async () => {
    const conversation = await chat();
    const { thread, lead_id } = await createLeadFromConversation(String(conversation._id), { id: new Types.ObjectId().toHexString() });
    expect(thread.conversation.pipeline_lead).toEqual({
      id: lead_id,
      name: 'Asha',
      pipeline: 'GENERAL',
      stage: 'REPLIED',
      source: 'INSTAGRAM',
      created_at: expect.any(String),
      crm_type: null,
      crm_id: null,
      crm_url: null,
    });
  });

  it('says which CRM record it became, and where that moved since', async () => {
    const crmId = new Types.ObjectId().toHexString();
    const lead = await MarketingLeadModel.create({ name: 'Cafe', source: 'MANUAL', pipeline: 'VENUE', promoted: true, crm_ref: { kind: 'VENUE', id: crmId, promoted_at: new Date(), promoted_by: 'u' } });
    const conversation = await chat({ marketing_lead_id: lead._id });
    expect(await shown(conversation._id)).toMatchObject({ pipeline: 'VENUE', crm_type: 'VENUE_LEAD', crm_id: crmId, crm_url: expect.stringMatching(new RegExp(`/venue-leads/${crmId}/view$`)) });
    await MarketingLeadModel.updateOne({ _id: lead._id }, { $set: { 'crm_ref.lead_type': 'HOST_LEAD' } });
    expect(await shown(conversation._id)).toMatchObject({ crm_type: 'HOST_LEAD', crm_url: expect.stringMatching(new RegExp(`/host-leads/${crmId}/view$`)) });
  });

  it('is read for a lead kept without a date', async () => {
    const lead = await MarketingLeadModel.create({ name: 'Old', source: 'MANUAL' });
    await MarketingLeadModel.collection.updateOne({ _id: lead._id }, { $unset: { created_at: 1 } });
    expect((await pipelineLeads([String(lead._id)])).get(String(lead._id))).toMatchObject({ name: 'Old', created_at: null });
  });
});
