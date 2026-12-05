/**
 * Setting a club's WhatsApp up, by hand and through the API: who may, how a
 * group is resolved and checked, previews, tests, a manual announcement, the
 * log, retries and the global stop.
 */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { myAttendeeNameDisplay, setMyAttendeeNameDisplay } from '@modules/access/privacy/privacy.nameDisplay';
import { clubWhatsappResolvers } from '../../clubWa.resolver';
import { ClubWaDestinationStateModel, ClubWaEventModel, ClubWaSettingsModel } from '../../clubWa.model';
import { clubWaService } from '../../clubWa.service';
import { assertClubWaAccess, clubWaSettings } from '../../clubWa.settings';
import { ACCOUNT, automatedClub, booking, club, group, GROUP_JID, linkedAccount, pod, user } from '../support/clubWaFixtures';

const gateway = { sendText: jest.fn(), sendMedia: jest.fn() };
jest.mock('@modules/crm/whatsapp/whatsapp.gateway', () => ({ ...jest.requireActual('@modules/crm/whatsapp/whatsapp.gateway'), gatewayClient: async () => gateway }));
jest.mock('@utils/audit-actor', () => ({ auditActorName: async () => 'Asha Admin' }));

const refusal = (code: string, field?: string) => expect.objectContaining({ extensions: expect.objectContaining({ code, ...(field ? { field } : {}) }) });
const admin = { id: new Types.ObjectId().toHexString(), roles: ['SUPER_ADMIN'] };
const ctxOf = (who: { id: string; roles: string[] } | null) => makeContext(who);
const destination = (over: Record<string, unknown> = {}) => ({ account_key: ACCOUNT.key, group_jid: GROUP_JID, ...over });

beforeEach(async () => {
  gateway.sendText.mockReset().mockResolvedValue({ id: 'wamid-1' });
  gateway.sendMedia.mockReset().mockResolvedValue({ id: 'wamid-2' });
  await linkedAccount();
  await group();
});

describe('who may', () => {
  it('lets club writers and that club’s admins in, and nobody else', async () => {
    const clubAdmin = new Types.ObjectId();
    const clubId = await club({ admin_user_ids: [clubAdmin] });
    await expect(assertClubWaAccess({ id: admin.id, roles: ['CITY_ADMIN'] }, String(clubId))).resolves.toEqual(clubId);
    await expect(assertClubWaAccess({ id: String(clubAdmin), roles: ['USER'] }, String(clubId))).resolves.toEqual(clubId);
    await expect(assertClubWaAccess({ id: new Types.ObjectId().toHexString(), roles: ['USER', 'HOST'] }, String(clubId))).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(assertClubWaAccess(admin, 'nope')).rejects.toEqual(refusal('BAD_USER_INPUT', 'club_id'));
  });

  it('refuses every field to somebody who is not signed in, or not allowed', async () => {
    const clubId = String(await club());
    await expect(clubWhatsappResolvers.Query.clubWhatsappSettings({}, { club_id: clubId }, ctxOf(null))).rejects.toEqual(refusal('UNAUTHENTICATED'));
    const member = ctxOf({ id: new Types.ObjectId().toHexString(), roles: ['USER'] });
    await expect(clubWhatsappResolvers.Mutation.sendClubWhatsappTest({}, { club_id: clubId }, member)).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(clubWhatsappResolvers.Query.clubWhatsappGlobalStop({}, {}, ctxOf({ id: admin.id, roles: ['CITY_ADMIN'] }))).rejects.toEqual(refusal('FORBIDDEN'));
  });
});

describe('saving', () => {
  it('starts with only the joining triggers on, and resolves the group from its JID', async () => {
    const clubId = await club();
    const saved = await clubWaSettings.save(clubId, { enabled: true, destinations: [destination()] }, admin);
    expect(saved).toMatchObject({
      enabled: true,
      group_provider: 'OPENWA',
      destinations: [{ account_phone: ACCOUNT.phone, session_id: 'duncit-crm', group_jid: GROUP_JID, community_jid: '120363000000000099@g.us', group_name: 'Sketchers Lucknow', primary: true, batch_minutes: 5, min_interval_minutes: 10 }],
    });
    expect(saved.triggers.filter((entry) => entry.enabled).map((entry) => entry.trigger)).toEqual(['MEMBER_JOINED', 'FREE_BOOKING_CONFIRMED', 'PAID_BOOKING_CONFIRMED']);
    expect(saved.announcement_template).toContain('{{numbered_confirmed_attendee_list}}');
  });

  it('changes only the triggers sent, and keeps one primary group', async () => {
    const clubId = await club();
    await group({ group_jid: '120363000000000002@g.us', name: 'Second' });
    await clubWaSettings.save(clubId, { enabled: true, destinations: [destination()] }, admin);
    const saved = await clubWaSettings.save(
      clubId,
      { enabled: true, triggers: [{ trigger: 'POD_SOLD_OUT', enabled: true }], destinations: [destination({ primary: true }), destination({ group_jid: '120363000000000002@g.us', primary: true, batch_minutes: 30 })] },
      admin
    );
    expect(saved.triggers.find((entry) => entry.trigger === 'POD_SOLD_OUT')?.enabled).toBe(true);
    expect(saved.triggers.find((entry) => entry.trigger === 'MEMBER_JOINED')?.enabled).toBe(true);
    expect(saved.destinations.map((entry) => entry.primary)).toEqual([true, false]);
    expect(saved.destinations[1].batch_minutes).toBe(30);
  });

  it.each([
    ['an unknown account', { account_key: 'nobody' }, 'account_key'],
    ['a group the account is not in', { group_jid: '120363000000000777@g.us' }, 'group_jid'],
    ['a chat that is not a group', { group_jid: '919800000002@c.us' }, ''],
    ['a batching window that is not offered', { batch_minutes: 7 }, ''],
  ])('refuses %s', async (_what, over, field) => {
    await expect(clubWaSettings.save(await club(), { enabled: true, destinations: [destination(over)] }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT', field || undefined));
  });

  it('refuses a group where only admins post and the account is not one, the same group twice, and AiSensy for groups', async () => {
    const clubId = await club();
    await group({ group_jid: '120363000000000003@g.us', is_announce: true, accounts: [{ phone: ACCOUNT.phone, is_admin: false }] });
    await expect(clubWaSettings.save(clubId, { enabled: true, destinations: [destination({ group_jid: '120363000000000003@g.us' })] }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT', 'group_jid'));
    await expect(clubWaSettings.save(clubId, { enabled: true, destinations: [destination(), destination()] }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT', 'destinations'));
    await expect(clubWaSettings.save(clubId, { enabled: true, group_provider: 'AISENSY', destinations: [destination()] }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT', 'group_provider'));
  });

  it('reads defaults for a club that never saved', async () => {
    await expect(clubWaSettings.get(await club())).resolves.toMatchObject({ enabled: false, destinations: [], updated_at: null });
  });
});

describe('by hand', () => {
  it('lists the groups each connected account can post in', async () => {
    await group({ group_jid: '120363000000000004@g.us', name: 'Announcements', is_announce: true, accounts: [{ phone: ACCOUNT.phone, is_admin: false }] });
    const choices = await clubWaService.groupChoices();
    expect(choices.map(({ group_jid, can_post }) => [group_jid, can_post])).toEqual([
      ['120363000000000004@g.us', false],
      [GROUP_JID, true],
    ]);
  });

  it('previews with the next pod, sends a marked test, and announces a pod once', async () => {
    const { clubId } = await automatedClub();
    const podId = await pod(clubId, { pod_date_time: new Date(Date.now() + 86_400_000) });
    await booking(podId, await user('Asha'));
    const preview = await clubWaService.preview(clubId);
    expect(preview).toMatchObject({ pod_id: String(podId), banner_url: 'https://ik.imagekit.io/duncit/banner.jpg' });
    expect(preview.announcement).toContain('1. Asha');
    expect(preview.welcome).toContain('Asha just joined');

    const test = await clubWhatsappResolvers.Mutation.sendClubWhatsappTest({}, { club_id: String(clubId) }, ctxOf(admin));
    expect(test).toMatchObject({ status: 'SENT', source: 'MANUAL', trigger: 'TEST', initiated_by_name: 'Asha Admin' });
    expect(gateway.sendText.mock.calls[0][2].startsWith('[Test] ')).toBe(true);

    const once = await clubWhatsappResolvers.Mutation.announcePodOnWhatsapp({}, { club_id: String(clubId), pod_id: String(podId) }, ctxOf(admin));
    expect(once).toMatchObject({ status: 'SENT', trigger: 'POD_ANNOUNCEMENT', media_url: 'https://ik.imagekit.io/duncit/banner.jpg' });
    await expect(clubWaService.announcePod(clubId, String(podId), null, admin, 'Asha')).rejects.toEqual(refusal('BAD_USER_INPUT', 'pod_id'));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
  });

  it('refuses to announce another club’s pod, a hidden pod, a group of another club, or over a disconnected account', async () => {
    const { clubId } = await automatedClub();
    const foreign = await pod(await club());
    await expect(clubWaService.announcePod(clubId, String(foreign), null, admin, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT', 'pod_id'));
    await expect(clubWaService.announcePod(clubId, String(await pod(clubId, { is_hidden: true })), null, admin, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT', 'pod_id'));
    await expect(clubWaService.announcePod(clubId, String(await pod(clubId)), String(new Types.ObjectId()), admin, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT', 'destination_id'));
    await WaConnectionModel.collection.updateOne({ key: 'default' }, { $set: { status: 'DISCONNECTED' } });
    await expect(clubWaService.sendTest(clubId, null, admin, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT', 'destination_id'));
    await expect(clubWaService.sendTest(await club(), null, admin, 'A')).rejects.toEqual(refusal('BAD_USER_INPUT', 'club_id'));
  });

  it('reads the log and the automation status, retries a failure, and stops every club', async () => {
    const { clubId, destinationId } = await automatedClub();
    await clubWaService.sendTest(clubId, null, admin, 'A');
    await expect(clubWaService.communications(clubId, {})).resolves.toMatchObject({ total: 1, rows: [{ trigger: 'TEST', recipient_kind: 'GROUP' }] });

    const failed = await ClubWaEventModel.create({ event_key: 'x', club_id: clubId, trigger: 'MEMBER_JOINED', status: 'FAILED', reason: 'SEND_FAILED', attempts: 5 });
    await ClubWaDestinationStateModel.create({ club_id: clubId, destination_id: destinationId, last_sent_at: new Date() });
    const status = await clubWaService.automationStatus(clubId);
    expect(status).toMatchObject({ global_paused: false, pending: 0, failed: [{ id: String(failed._id), reason: 'SEND_FAILED' }], destinations: [{ account_problem: null, last_error: '' }] });
    expect(status.destinations[0].next_eligible_at).not.toBeNull();

    await expect(clubWhatsappResolvers.Mutation.retryClubWhatsappEvent({}, { club_id: String(clubId), event_id: String(failed._id) }, ctxOf(admin))).resolves.toBe(true);
    expect(await ClubWaEventModel.findById(failed._id).lean()).toMatchObject({ status: 'PENDING', attempts: 0 });
    await expect(clubWaService.retryEvent(clubId, String(failed._id))).rejects.toEqual(refusal('BAD_USER_INPUT', 'event_id'));
    await expect(clubWaService.retryEvent(clubId, 'nope')).rejects.toEqual(refusal('BAD_USER_INPUT', 'event_id'));

    const stopped = await clubWhatsappResolvers.Mutation.setClubWhatsappGlobalStop({}, { paused: true, reason: ' Meta review ' }, ctxOf(admin));
    expect(stopped).toMatchObject({ paused: true, reason: 'Meta review' });
    await expect(clubWhatsappResolvers.Query.clubWhatsappGlobalStop({}, {}, ctxOf(admin))).resolves.toMatchObject({ paused: true });
  });

  it('lets a club admin tune the groups a club writer mapped, never see or add another', async () => {
    const clubAdmin = new Types.ObjectId();
    const clubId = String(await club({ admin_user_ids: [clubAdmin] }));
    const ctx = ctxOf({ id: String(clubAdmin), roles: ['USER'] });
    await group({ group_jid: '120363000000000005@g.us', name: 'Another club’s group' });

    await expect(clubWhatsappResolvers.Query.clubWhatsappGroupChoices({}, { club_id: clubId }, ctx)).resolves.toEqual([]);
    await expect(clubWhatsappResolvers.Mutation.saveClubWhatsappSettings({}, { club_id: clubId, input: { enabled: true, destinations: [destination()] } }, ctx)).rejects.toEqual(refusal('FORBIDDEN', 'destinations'));

    await clubWhatsappResolvers.Mutation.saveClubWhatsappSettings({}, { club_id: clubId, input: { enabled: false, destinations: [destination()] } }, ctxOf(admin));
    await clubWhatsappResolvers.Mutation.saveClubWhatsappSettings({}, { club_id: clubId, input: { enabled: true, destinations: [destination({ batch_minutes: 15 })] } }, ctx);
    await expect(clubWhatsappResolvers.Query.clubWhatsappSettings({}, { club_id: clubId }, ctx)).resolves.toMatchObject({ enabled: true, destinations: [{ batch_minutes: 15 }], updated_at: expect.any(String) });
    const choices = await clubWhatsappResolvers.Query.clubWhatsappGroupChoices({}, { club_id: clubId }, ctx);
    expect(choices.map((choice) => choice.group_jid)).toEqual([GROUP_JID]);
    await expect(clubWhatsappResolvers.Mutation.saveClubWhatsappSettings({}, { club_id: clubId, input: { enabled: true, destinations: [destination(), destination({ group_jid: '120363000000000005@g.us' })] } }, ctx)).rejects.toEqual(refusal('FORBIDDEN', 'destinations'));
    await expect(clubWhatsappResolvers.Query.clubWhatsappPreview({}, { club_id: clubId }, ctx)).resolves.toMatchObject({ announcement: null });
    await expect(clubWhatsappResolvers.Query.clubWhatsappCommunications({}, { club_id: clubId }, ctx)).resolves.toMatchObject({ total: 0 });
    await expect(clubWhatsappResolvers.Query.clubWhatsappAutomationStatus({}, { club_id: clubId }, ctx)).resolves.toMatchObject({ pending: 0 });
    expect(await ClubWaSettingsModel.countDocuments()).toBe(1);
  });
});

describe('how a member is named', () => {
  it('is the first name until they choose, and only one of the three choices', async () => {
    const asha = String(await user('Asha'));
    await expect(myAttendeeNameDisplay(asha)).resolves.toBe('FIRST_NAME');
    await expect(setMyAttendeeNameDisplay(asha, 'ANONYMOUS')).resolves.toBe('ANONYMOUS');
    await expect(myAttendeeNameDisplay(asha)).resolves.toBe('ANONYMOUS');
    await expect(setMyAttendeeNameDisplay(asha, 'EVERYTHING')).rejects.toEqual(refusal('BAD_USER_INPUT', 'display'));
  });
});
