/**
 * The dispatcher: a burst of bookings becomes one message after the batching
 * window, a group never hears from us more often than its minimum interval,
 * the same list is never posted twice, and nothing is lost while an account is
 * disconnected or the club is paused.
 */
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { WaCommunicationModel } from '@modules/platform/whatsapp/waCommunication.model';
import { dispatchClub, runClubWaTick, SKIP } from '../../clubWa.dispatch';
import { recordClubWaEvent } from '../../clubWa.events';
import { ClubWaDestinationStateModel, ClubWaEventModel, ClubWaGlobalModel, ClubWaSettingsModel } from '../../clubWa.model';
import { automatedClub, booking, GROUP_JID, linkedAccount, minutes, pod, T0, user } from '../support/clubWaFixtures';

const gateway = { sendText: jest.fn(), sendMedia: jest.fn() };
jest.mock('@modules/crm/whatsapp/whatsapp.gateway', () => ({ ...jest.requireActual('@modules/crm/whatsapp/whatsapp.gateway'), gatewayClient: async () => gateway }));

afterEach(() => jest.restoreAllMocks());

beforeEach(async () => {
  gateway.sendText.mockReset().mockResolvedValue({ messageId: 'wamid-text' });
  gateway.sendMedia.mockReset().mockResolvedValue({ messageId: 'wamid-media' });
  await linkedAccount();
});

/** Queues a happening as if it occurred at `at`. */
async function happen(trigger: Parameters<typeof recordClubWaEvent>[0]['trigger'], key: string, ids: { club_id?: unknown; pod_id?: unknown; user_id?: unknown }, at = T0) {
  await recordClubWaEvent({ trigger, key, ...(ids as object) });
  // created_at is immutable through the model, so the clock is set on the collection.
  await ClubWaEventModel.collection.updateOne({ event_key: `${trigger}:${key}` }, { $set: { created_at: at } });
}

async function bookedPod() {
  const { clubId, destinationId } = await automatedClub();
  const podId = await pod(clubId);
  const asha = await user('Asha');
  const ravi = await user('Ravi');
  await booking(podId, asha);
  await happen('FREE_BOOKING_CONFIRMED', 'm1', { pod_id: podId, user_id: asha });
  await booking(podId, ravi);
  await happen('PAID_BOOKING_CONFIRMED', 'payment:p2', { pod_id: podId, user_id: ravi }, minutes(1));
  return { clubId, destinationId, podId };
}

const sent = () => WaCommunicationModel.find({ status: 'SENT' }).sort({ created_at: 1 }).lean();

describe('batching', () => {
  it('waits for the window, then posts ONE announcement with the latest list and the banner', async () => {
    const { clubId, podId } = await bookedPod();
    await dispatchClub(clubId, minutes(4));
    expect(gateway.sendMedia).not.toHaveBeenCalled();

    await dispatchClub(clubId, minutes(5));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
    const [session, kind, input] = gateway.sendMedia.mock.calls[0];
    expect([session, kind, input.chatId, input.url]).toEqual(['duncit-crm', 'image', GROUP_JID, 'https://ik.imagekit.io/duncit/banner.jpg']);
    expect(input.caption).toContain('1. Asha\n2. Ravi');
    expect(input.caption).toContain('Confirmed: 2/10');

    expect(await sent()).toMatchObject([{ provider: 'OPENWA', recipient_kind: 'GROUP', destination: GROUP_JID, club_id: clubId, pod_id: podId, source: 'AUTOMATION', trigger: 'POD_ANNOUNCEMENT', provider_message_id: 'wamid-media', event_count: 2 }]);
    expect(await ClubWaEventModel.find().select('status sent_any').lean()).toMatchObject([
      { status: 'SENT', sent_any: true },
      { status: 'SENT', sent_any: true },
    ]);
  });

  it('keeps a later booking for the next window after the minimum interval, then posts the new list', async () => {
    const { clubId, podId } = await bookedPod();
    await dispatchClub(clubId, minutes(5));
    const kiran = await user('Kiran');
    await booking(podId, kiran);
    await happen('FREE_BOOKING_CONFIRMED', 'm3', { pod_id: podId, user_id: kiran }, minutes(6));

    await dispatchClub(clubId, minutes(12));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
    const status = await ClubWaDestinationStateModel.findOne().lean();
    expect(status?.last_sent_at).toEqual(minutes(5));

    await dispatchClub(clubId, minutes(15));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(2);
    expect(gateway.sendMedia.mock.calls[1][2].caption).toContain('3. Kiran');
  });
});

describe('repeats', () => {
  it('holds back a list that did not change, and records why', async () => {
    const { clubId, podId } = await bookedPod();
    await dispatchClub(clubId, minutes(5));
    // A booking that came and went: the list reads the same again.
    await happen('ATTENDEE_BACKOUT', 'b1', { pod_id: podId }, minutes(6));
    await dispatchClub(clubId, minutes(20));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
    expect(await WaCommunicationModel.findOne({ status: 'SUPPRESSED' }).lean()).toMatchObject({ error: SKIP.DUPLICATE, trigger: 'POD_ANNOUNCEMENT' });
    expect(await ClubWaEventModel.findOne({ trigger: 'ATTENDEE_BACKOUT' }).lean()).toMatchObject({ status: 'SUPPRESSED', reason: SKIP.DUPLICATE });
  });

  it('posts once when two ticks race for the same group', async () => {
    const { clubId } = await bookedPod();
    await Promise.all([dispatchClub(clubId, minutes(5)), dispatchClub(clubId, minutes(5))]);
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
  });
});

describe('waiting without losing anything', () => {
  it('pauses on a disconnected account and posts once it is back', async () => {
    const { clubId } = await bookedPod();
    await WaConnectionModel.collection.updateOne({ key: 'default' }, { $set: { status: 'DISCONNECTED' } });
    await dispatchClub(clubId, minutes(5));
    expect(gateway.sendMedia).not.toHaveBeenCalled();
    expect(await ClubWaDestinationStateModel.findOne().lean()).toMatchObject({ last_error: 'ACCOUNT_DISCONNECTED' });
    expect(await ClubWaEventModel.countDocuments({ status: 'PENDING' })).toBe(2);

    await WaConnectionModel.collection.updateOne({ key: 'default' }, { $set: { status: 'CONNECTED' } });
    await dispatchClub(clubId, minutes(6));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
  });

  it('keeps events while the club is paused or every club is stopped', async () => {
    const { clubId } = await bookedPod();
    await ClubWaSettingsModel.updateOne({ club_id: clubId }, { $set: { paused: true } });
    await dispatchClub(clubId, minutes(5));
    await ClubWaSettingsModel.updateOne({ club_id: clubId }, { $set: { paused: false } });
    await ClubWaGlobalModel.create({ key: 'GLOBAL', paused: true });
    expect(await runClubWaTick(minutes(5))).toBe(0);
    expect(gateway.sendMedia).not.toHaveBeenCalled();
    expect(await ClubWaEventModel.countDocuments({ status: 'PENDING' })).toBe(2);

    await ClubWaGlobalModel.updateOne({ key: 'GLOBAL' }, { $set: { paused: false } });
    expect(await runClubWaTick(minutes(5))).toBe(1);
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
  });

  it('retries a failed send, and gives up after five tries', async () => {
    const { clubId } = await bookedPod();
    gateway.sendMedia.mockRejectedValue(new Error('OpenWA POST failed (500)'));
    for (let attempt = 0; attempt < 5; attempt += 1) await dispatchClub(clubId, minutes(5 + attempt));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(5);
    expect(await WaCommunicationModel.countDocuments({ status: 'FAILED', error: 'OpenWA POST failed (500)' })).toBe(5);
    expect(await ClubWaDestinationStateModel.findOne().lean()).toMatchObject({ last_error: 'OpenWA POST failed (500)', claim_id: '' });

    await dispatchClub(clubId, minutes(11));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(5);
    expect(await ClubWaEventModel.find().select('status reason').lean()).toMatchObject([
      { status: 'FAILED', reason: SKIP.GAVE_UP },
      { status: 'FAILED', reason: SKIP.GAVE_UP },
    ]);
  });
});

describe('what each happening becomes', () => {
  it('welcomes everybody who joined the club in one message, as text', async () => {
    const { clubId } = await automatedClub();
    const [asha, kiran] = await Promise.all([user('Asha'), user('Kiran', '', 'ANONYMOUS')]);
    await happen('MEMBER_JOINED', 'f1', { club_id: clubId, user_id: asha });
    await happen('MEMBER_JOINED', 'f2', { club_id: clubId, user_id: kiran });
    await dispatchClub(clubId, minutes(5));
    expect(gateway.sendText).toHaveBeenCalledWith('duncit-crm', GROUP_JID, expect.stringContaining('Asha and 1 new member just joined the club.'));
  });

  it('announces a cancellation instead of the list, and drops the list update', async () => {
    const { clubId, podId } = await bookedPod();
    await happen('POD_CANCELLED', 'c1', { pod_id: podId }, minutes(2));
    await dispatchClub(clubId, minutes(7));
    expect(gateway.sendMedia).not.toHaveBeenCalled();
    expect(gateway.sendText.mock.calls[0][2]).toContain('is cancelled');
    expect(await ClubWaEventModel.countDocuments({ status: 'SKIPPED', reason: SKIP.NOTHING_TO_SAY })).toBe(2);
  });

  it('says nothing about a pod that is gone, and closes its events', async () => {
    const { clubId, podId } = await bookedPod();
    await ClubWaSettingsModel.db.collection('pods').updateOne({ _id: podId }, { $set: { is_hidden: true } });
    await dispatchClub(clubId, minutes(5));
    expect(gateway.sendMedia).not.toHaveBeenCalled();
    expect(await ClubWaEventModel.countDocuments({ status: 'SKIPPED', reason: SKIP.NOTHING_TO_SAY })).toBe(2);
  });

  it.each([
    ['automation was switched off', { enabled: false }, SKIP.AUTOMATION_OFF],
    ['the group provider cannot post to groups', { group_provider: 'AISENSY' }, SKIP.GROUP_PROVIDER],
    ['no group is left on', { 'destinations.0.enabled': false }, SKIP.NO_DESTINATION],
    ['the trigger was switched off', { 'triggers.FREE_BOOKING_CONFIRMED': false, 'triggers.PAID_BOOKING_CONFIRMED': false }, SKIP.TRIGGER_OFF],
  ])('closes waiting events when %s, never switching provider', async (_what, set, reason) => {
    const { clubId } = await bookedPod();
    await ClubWaSettingsModel.updateOne({ club_id: clubId }, { $set: set });
    await dispatchClub(clubId, minutes(5));
    expect(gateway.sendMedia).not.toHaveBeenCalled();
    expect(gateway.sendText).not.toHaveBeenCalled();
    expect(await ClubWaEventModel.countDocuments({ status: 'SKIPPED', reason })).toBe(2);
  });
});

describe('when dispatch itself breaks', () => {
  it('lets the group go and says why, so the next tick can try again', async () => {
    const { clubId } = await bookedPod();
    jest.spyOn(WaCommunicationModel, 'create').mockRejectedValueOnce(new Error('log down') as never);
    await expect(dispatchClub(clubId, minutes(5))).rejects.toThrow('log down');
    expect(await ClubWaDestinationStateModel.findOne().lean()).toMatchObject({ claim_id: '', claimed_at: null, last_error: 'log down' });
    await dispatchClub(clubId, minutes(6));
    expect(gateway.sendMedia).toHaveBeenCalledTimes(1);
  });
});
