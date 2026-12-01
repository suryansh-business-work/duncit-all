/**
 * A chat's person, as the network knows them, against a real database: name
 * and username kept, the picture copied into our own store, asked for once
 * and again after a week, and a refusal told to whoever pressed Refresh. The
 * network and the copy are faked.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/meta.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/meta.messaging'),
  participantProfile: jest.fn(),
}));
jest.mock('@modules/platform/uploadedFile/uploadedFile.import', () => ({ importUploadFromUrl: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { importUploadFromUrl } from '@modules/platform/uploadedFile/uploadedFile.import';
import { SocialApiError } from '../../providers/http';
import { participantProfile } from '../../providers/meta.messaging';
import { refreshProfiles } from '../../social.chat.profile';
import { socialChatResolvers } from '../../social.chat.resolver';
import { SocialConversationModel } from '../../social.conversation.model';
import { socialCredentials } from '../../social.credentials';
import { SocialAccountModel } from '../../social.model';

const m = (fn: unknown) => fn as jest.Mock;
const CREDS = { clientId: 'app-1', clientSecret: 'app-secret', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const DAY = 86_400_000;
const PICTURE = 'https://scontent.cdninstagram.com/asha.jpg';
const KEPT = 'https://ik.imagekit.io/duncit/social/chat-people/instagram-igsid-1.jpg';
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const ago = (ms: number) => new Date(Date.now() - ms);

let accountId = '';
const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: `ig-${new Types.ObjectId().toHexString()}`,
    name: 'Duncit IG',
    access_token: 'plain-token',
    scopes: ['instagram_manage_messages'],
    meta: { login: 'FACEBOOK', page_id: 'page-1' },
    ...over,
  });
const chat = (participant: Record<string, unknown> = {}, over: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: accountId,
    platform: 'INSTAGRAM',
    last_inbound_at: new Date(),
    last_message_at: new Date(),
    ...over,
    participant: { external_id: 'igsid-1', ...participant },
  });
const personOf = async (id: unknown) => (await SocialConversationModel.findById(id).lean())?.participant;

/** The first use of a collection builds its indexes, which a slow machine takes its time over. */
beforeAll(() => Promise.all([SocialConversationModel.init(), SocialAccountModel.init()]), 60_000);

beforeEach(async () => {
  for (const fn of [socialCredentials, participantProfile, importUploadFromUrl]) m(fn).mockReset();
  m(socialCredentials).mockResolvedValue(CREDS);
  m(participantProfile).mockResolvedValue({ username: 'asha.k', name: 'Asha K', avatar_url: PICTURE });
  m(importUploadFromUrl).mockResolvedValue({ public_url: KEPT });
  accountId = String((await account())._id);
});

describe('refreshProfiles', () => {
  it('keeps the person’s name and username, and a copy of their picture', async () => {
    const own = await chat();
    await expect(refreshProfiles()).resolves.toBe(1);
    expect(m(participantProfile).mock.calls[0].slice(1)).toEqual(['igsid-1', CREDS]);
    expect(importUploadFromUrl).toHaveBeenCalledWith({
      url: PICTURE,
      folder: '/social/chat-people',
      fileName: 'instagram-igsid-1',
      userId: '',
      meta: { surface: 'SYSTEM', origin: 'social-chat-profile' },
    });
    expect(await personOf(own._id)).toEqual({ external_id: 'igsid-1', username: 'asha.k', name: 'Asha K', avatar_url: KEPT, profile_checked_at: expect.any(Date) });
  });

  it('asks once, and again after a week only about somebody who has written since', async () => {
    await chat();
    await refreshProfiles();
    await expect(refreshProfiles()).resolves.toBe(0);
    await expect(refreshProfiles(Date.now() + 6 * DAY)).resolves.toBe(0);
    expect(participantProfile).toHaveBeenCalledTimes(1);
    const later = Date.now() + 8 * DAY;
    await expect(refreshProfiles(later)).resolves.toBe(0);
    await SocialConversationModel.updateMany({}, { $set: { last_inbound_at: new Date(later - DAY) } });
    await expect(refreshProfiles(later)).resolves.toBe(1);
    expect(participantProfile).toHaveBeenCalledTimes(2);
  });

  it('leaves as it was what the network does not say', async () => {
    const own = await chat({ username: 'asha.k', name: 'Asha', avatar_url: KEPT });
    m(participantProfile).mockResolvedValue({ username: '', name: 'Asha Kumari', avatar_url: '' });
    await refreshProfiles();
    expect(importUploadFromUrl).not.toHaveBeenCalled();
    expect(await personOf(own._id)).toMatchObject({ username: 'asha.k', name: 'Asha Kumari', avatar_url: KEPT });
  });

  it('copies no picture that is in our own store already', async () => {
    const own = await chat();
    m(participantProfile).mockResolvedValue({ username: '', name: '', avatar_url: KEPT });
    await refreshProfiles();
    expect(importUploadFromUrl).not.toHaveBeenCalled();
    expect(await personOf(own._id)).toMatchObject({ avatar_url: KEPT, name: '', username: '' });
  });

  it('keeps the picture shown before when the copy fails, or the network’s own when there was none', async () => {
    m(importUploadFromUrl).mockRejectedValue(new Error('too big'));
    const known = await chat({ avatar_url: KEPT });
    const unknown = await chat({ external_id: 'igsid-2' });
    await expect(refreshProfiles()).resolves.toBe(2);
    expect(await personOf(known._id)).toMatchObject({ avatar_url: KEPT, name: 'Asha K' });
    expect(await personOf(unknown._id)).toMatchObject({ avatar_url: PICTURE, name: 'Asha K' });
  });

  it('keeps the picture shown before when the copy has no address', async () => {
    m(importUploadFromUrl).mockResolvedValue({ public_url: null });
    const own = await chat({ avatar_url: KEPT });
    await refreshProfiles();
    expect(await personOf(own._id)).toMatchObject({ avatar_url: KEPT });
  });

  it('counts somebody the network will not name as asked, and goes on to the next', async () => {
    const refused = await chat({ external_id: 'igsid-gone', username: 'old' });
    const known = await chat({ external_id: 'igsid-2' }, { last_message_at: ago(1000) });
    m(participantProfile).mockImplementation(async (_handle: unknown, id: string) => {
      if (id === 'igsid-gone') throw new SocialApiError('Facebook', 400, '(#100) no such person', false, { code: 100 });
      return { username: 'ravi', name: 'Ravi', avatar_url: '' };
    });
    await expect(refreshProfiles()).resolves.toBe(1);
    expect(await personOf(refused._id)).toMatchObject({ username: 'old', profile_checked_at: expect.any(Date) });
    expect(await personOf(known._id)).toMatchObject({ username: 'ravi' });
    await expect(refreshProfiles()).resolves.toBe(0);
    expect(participantProfile).toHaveBeenCalledTimes(2);
  });

  it('asks nothing through an account that needs reconnecting, and not again the next minute', async () => {
    await SocialAccountModel.updateOne({ _id: accountId }, { $set: { status: 'EXPIRED' } });
    const own = await chat();
    await expect(refreshProfiles()).resolves.toBe(0);
    expect(participantProfile).not.toHaveBeenCalled();
    expect((await personOf(own._id))?.profile_checked_at).toBeInstanceOf(Date);
  });

  it('asks about twenty at a time, the latest chats first', async () => {
    for (let at = 0; at < 21; at += 1) await chat({ external_id: `p-${at}` }, { last_message_at: ago(at * 1000) });
    m(participantProfile).mockResolvedValue({ username: '', name: '', avatar_url: '' });
    await expect(refreshProfiles()).resolves.toBe(20);
    expect((await SocialConversationModel.find({ 'participant.profile_checked_at': null }).lean()).map((one) => one.participant.external_id)).toEqual(['p-20']);
  });
});

describe('refreshSocialParticipant', () => {
  const refresh = (id: string, roles = ['MARKETING_EDITOR']) => socialChatResolvers.Mutation.refreshSocialParticipant(undefined, { id }, makeContext({ roles }));

  it('asks again at once and hands the chat back, with the person’s own page', async () => {
    const own = await chat({ username: 'old', profile_checked_at: new Date() });
    const { conversation } = await refresh(String(own._id));
    expect(conversation.participant).toEqual({ external_id: 'igsid-1', username: 'asha.k', name: 'Asha K', avatar_url: KEPT, profile_url: 'https://www.instagram.com/asha.k/' });
  });

  it('tells whoever pressed it that the network refused, and keeps what was there', async () => {
    const own = await chat({ username: 'asha.k' });
    m(participantProfile).mockRejectedValue(new SocialApiError('Facebook', 400, '(#100) no such person', false, { code: 100 }));
    const refused = refresh(String(own._id));
    await expect(refused).rejects.toEqual(refusal('LOOKUP_FAILED'));
    await expect(refused).rejects.toThrow('The network did not give this person’s profile: The network refused the message.');
    expect(await personOf(own._id)).toMatchObject({ username: 'asha.k', profile_checked_at: null });
    expect((await SocialAccountModel.findById(accountId).lean())?.status).toBe('CONNECTED');
  });

  it('marks the account for reconnecting when its connection is dead', async () => {
    const own = await chat();
    m(participantProfile).mockRejectedValue(new SocialApiError('Facebook', 401, 'token expired', true, { code: 190 }));
    await expect(refresh(String(own._id))).rejects.toEqual(refusal('LOOKUP_FAILED'));
    expect((await SocialAccountModel.findById(accountId).lean())?.status).toBe('EXPIRED');
    // Now the account itself is what refuses.
    await expect(refresh(String(own._id))).rejects.toEqual(refusal('BAD_USER_INPUT'));
  });

  it('is refused for a chat that does not exist, for a missing permission, and to anyone else', async () => {
    const own = await chat();
    await expect(refresh('nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(refresh(new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(refresh(String(own._id), ['CRM_MANAGER'])).rejects.toEqual(refusal('FORBIDDEN'));
    await SocialAccountModel.updateOne({ _id: accountId }, { $set: { scopes: [] } });
    await expect(refresh(String(own._id))).rejects.toEqual(refusal('NOT_CONFIGURED'));
    expect(participantProfile).not.toHaveBeenCalled();
  });
});
