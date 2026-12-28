jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(async () => true),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(async () => true),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.insights'),
  aisensyWallet: jest.fn(),
}));

import mongoose from 'mongoose';
import { aisensyWallet } from '@modules/platform/aisensy/aisensy.insights';
import { listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { AudienceListModel } from '../../../audienceList.model';
import { WaCampaignModel, type WaCampaignDoc } from '../../../waCampaign.model';
import { waCampaignService } from '../../../waCampaign.service';
import { AppRecipientModel } from '../../app/appCampaignRecipient.model';
import { retryNotification } from '../../app/app.service';
import { campaignOf, launch, written } from '../../app/__tests__/helpers';
import { audienceSnapshot, isOnHold } from '../../campaignAudience';
import { checkAudience } from '../../campaignCheck';
import { forgetCampaignSettings } from '../../campaignSettings.service';
import { emailCampaignById, launchEmail, launchEmailCampaign, retryEmail, saveEmailCampaign } from '../../email/email.service';
import { launchWhatsappCampaign, retryWhatsappCampaign, whatsappCampaignById } from '../../whatsapp/whatsapp.service';
import { forgetWalletChecks } from '../../whatsapp/whatsapp.engine';
import { forgetWallet } from '../../whatsapp/whatsapp.wallet';
import { MJML, emailRows, mailServer, member, memberList, runEmail, runWhatsapp, waRows } from '../helpers';
import { aisensyCampaign, aisensyTemplate, draftWhatsapp, wallet } from '../whatsappHelpers';

/** A list named "Do Not Send" is on hold: no channel and no route writes to it, now, later or again. */

const HELD = 'Cricket Club - Do Not Send';
const REFUSED = {
  message: `"${HELD}" says Do Not Send, so no campaign can go to it. Rename the list once these people have agreed to hear from you.`,
  extensions: { code: 'BAD_USER_INPUT', field: 'audience' },
};
const DAY = 86_400_000;

let mail: ReturnType<typeof mailServer>;
let send: jest.SpyInstance;
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(async () => {
  forgetCampaignSettings();
  forgetWallet();
  forgetWalletChecks();
  jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate()]);
  jest.mocked(aisensyWallet).mockResolvedValue(wallet());
  mail = mailServer();
  send = jest.spyOn(aisensyService, 'send').mockResolvedValue({ ok: true, submitted_message_id: 'm1', message: 'ok' });
  await member({ email: 'ana@x.com', phone: '9876500001', platforms: ['ANDROID'] });
});
afterEach(() => {
  mail.restore();
  jest.restoreAllMocks();
});

const listOf = (id: string) => ({ kind: 'LIST' as const, list_id: id });
const rename = (id: string, name: string) => AudienceListModel.updateOne({ _id: id }, { $set: { name } });
const draftEmail = (id: string) => saveEmailCampaign({ name: 'News', audience: listOf(id), subject: 'Hello there', body_mode: 'MJML', body: MJML }, null);
const runs = () => WaCampaignModel.find().lean<WaCampaignDoc[]>();

describe('the name that puts a list on hold', () => {
  it.each(['Do Not Send', 'leads — DO NOT SEND', 'do_not_send_leads', 'Cricket (do-not  send yet)'])('%s does', (name) => expect(isOnHold(name)).toBe(true));
  it.each(['', 'Members', 'Do send', 'Do not call', 'Send reminders'])('%p does not', (name) => expect(isOnHold(name)).toBe(false));
});

describe('a campaign to a list on hold', () => {
  it('is told so by the audience check, on every channel', async () => {
    const list = await memberList(undefined, HELD);
    for (const channel of ['EMAIL', 'WHATSAPP', 'NOTIFICATION'] as const) {
      await expect(checkAudience({ channel, audience: listOf(list.id) })).rejects.toMatchObject(REFUSED);
    }
  });

  it('can be written, and launched only once the list is renamed', async () => {
    const list = await memberList(undefined, HELD);
    const draft = await draftWhatsapp({ audience: listOf(list.id) });
    await expect(launchWhatsappCampaign(draft.campaign_id, null)).rejects.toMatchObject(REFUSED);
    await expect(launchWhatsappCampaign(draft.campaign_id, new Date(Date.now() + DAY))).rejects.toMatchObject(REFUSED);
    expect((await whatsappCampaignById(draft.campaign_id)).status).toBe('DRAFT');
    expect(send).not.toHaveBeenCalled();

    await rename(list.id, 'Cricket Club - agreed');
    await launchWhatsappCampaign(draft.campaign_id, null);
    expect(await runWhatsapp(draft.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1 });
  });

  it('is refused by email, from the campaign screens and from the older route', async () => {
    const draft = await draftEmail((await memberList(undefined, HELD)).id);
    await expect(launchEmailCampaign(draft.campaign_id, null)).rejects.toMatchObject(REFUSED);
    await expect(launchEmail(draft, null)).rejects.toMatchObject(REFUSED);
    expect((await emailCampaignById(draft.campaign_id)).status).toBe('DRAFT');
    expect(mail.outbox).toEqual([]);
  });

  it('is refused in the app', async () => {
    const list = await memberList(undefined, HELD);
    await expect(launch(written({ audience: listOf(list.id) }))).rejects.toMatchObject(REFUSED);
  });

  it('is refused by the Communications console, and nothing is kept of it', async () => {
    const list = await memberList(undefined, HELD);
    const input = { name: 'Diwali blast', wa_campaign_name: 'diwali_offer', audience: 'AUDIENCE_LIST', audience_list_id: list.id, template_params: ['{{first_name}}', 'today'] };
    await expect(waCampaignService.send(input as never)).rejects.toMatchObject(REFUSED);
    expect(await runs()).toEqual([]);
  });

  it('may still leave that list out: it is who not to write to', async () => {
    await member({ first_name: 'Bo', email: 'bo@x.com', phone: '9876500002', city: 'Delhi' });
    const held = await memberList('Pune', HELD);
    const draft = await draftWhatsapp({ audience: { kind: 'ALL_USERS', exclude_list_ids: [held.id] } });
    const launched = await launchWhatsappCampaign(draft.campaign_id, null);
    expect(launched.audience_snapshot).toMatchObject({ name: '', excluded: [{ list_id: held.id, name: HELD }] });
    await runWhatsapp(draft.campaign_id);
    expect(send.mock.calls.map(([input]) => input.destination)).toEqual(['919876500002']);
  });

  it('is refused even when only the list itself is asked about', async () => {
    const list = await memberList(undefined, HELD);
    await expect(audienceSnapshot({ list_id: list.id, exclude_list_ids: [] })).rejects.toMatchObject(REFUSED);
  });
});

describe('a list put on hold after the launch', () => {
  it('fails a booked campaign when its time comes, with the reason, and writes to nobody', async () => {
    const list = await memberList();
    const draft = await draftWhatsapp({ audience: listOf(list.id) });
    await launchWhatsappCampaign(draft.campaign_id, new Date(Date.now() + DAY));
    await rename(list.id, HELD);
    expect(await runWhatsapp(draft.campaign_id, new Date(Date.now() + 2 * DAY))).toMatchObject({ status: 'FAILED', error: REFUSED.message });
    expect(await waRows(draft.campaign_id)).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it('stops the next run of one that repeats', async () => {
    const list = await memberList();
    const draft = await draftWhatsapp({ audience: listOf(list.id), repeat_every_days: 7 });
    await launchWhatsappCampaign(draft.campaign_id, null);
    await runWhatsapp(draft.campaign_id);
    await rename(list.id, HELD);
    await member({ first_name: 'Bo', email: 'bo@x.com', phone: '9876500002' });
    send.mockClear();
    const next = (await runs()).find((run) => run.status === 'SCHEDULED');
    expect(await runWhatsapp(next?.campaign_id ?? '', new Date(Date.now() + 8 * DAY))).toMatchObject({ status: 'FAILED', error: REFUSED.message });
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses to try its WhatsApp messages again', async () => {
    const list = await memberList();
    send.mockRejectedValueOnce(new Error('Busy'));
    const draft = await draftWhatsapp({ audience: listOf(list.id) });
    await launchWhatsappCampaign(draft.campaign_id, null);
    await runWhatsapp(draft.campaign_id);
    await rename(list.id, HELD);
    await expect(retryWhatsappCampaign(await whatsappCampaignById(draft.campaign_id))).rejects.toMatchObject(REFUSED);
    expect((await waRows(draft.campaign_id)).map((row) => row.status)).toEqual(['FAILED']);
  });

  it('refuses to try its emails again', async () => {
    const list = await memberList();
    mail.smtp.mockRejectedValueOnce(new Error('Connection reset'));
    const draft = await draftEmail(list.id);
    await launchEmailCampaign(draft.campaign_id, null);
    await runEmail(draft.campaign_id);
    await rename(list.id, HELD);
    await expect(retryEmail(await emailCampaignById(draft.campaign_id))).rejects.toMatchObject(REFUSED);
    expect((await emailRows(draft.campaign_id)).map((row) => row.status)).toEqual(['FAILED']);
  });

  it('refuses to try its notifications again', async () => {
    const list = await memberList();
    const id = await launch(written({ audience: listOf(list.id) }));
    await AppRecipientModel.create({ campaign_id: id, channel: 'NOTIFICATION', person_type: 'USER', slot: 'x', status: 'FAILED', reason: 'phones are away' });
    await rename(list.id, HELD);
    await expect(retryNotification(id)).rejects.toMatchObject(REFUSED);
    expect((await AppRecipientModel.findOne({ campaign_id: id }).lean())?.status).toBe('FAILED');
    expect((await campaignOf(id)).audience_snapshot).toMatchObject({ name: 'Members' });
  });
});
