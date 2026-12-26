/**
 * Running a WhatsApp group from CRM: what reaches the gateway for each action,
 * what is refused before it, what is written down, and who may.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { WaCommunicationModel } from '@modules/platform/whatsapp/waCommunication.model';
import { WaConnectionModel, WaGroupModel } from '../../whatsapp.model';
import { WaGatewayLogModel } from '../../whatsapp.model.ops';
import { waGroupsResolvers } from '../../whatsapp.groups.resolver';
import { waGroups } from '../../whatsapp.groups';
import { waPictureTimings } from '../../whatsapp.groups.picture';
import { WaGroupActionModel } from '@modules/platform/whatsapp/waGroupAction.model';

const gateway = {
  createGroup: jest.fn(),
  addParticipants: jest.fn(),
  removeParticipants: jest.fn(),
  promoteParticipants: jest.fn(),
  demoteParticipants: jest.fn(),
  setGroupSubject: jest.fn(),
  setGroupDescription: jest.fn(),
  setGroupPicture: jest.fn(),
  profilePicture: jest.fn(),
  groupInviteLink: jest.fn(),
  revokeGroupInvite: jest.fn(),
  sendText: jest.fn(),
  sendMedia: jest.fn(),
  history: jest.fn(),
};
jest.mock('../../whatsapp.gateway', () => ({ gatewayClient: async () => gateway }));
jest.mock('@utils/audit-actor', () => ({ auditActorName: async () => 'Ravi CRM' }));

const JID = '120363000000000011@g.us';
const by = { id: new Types.ObjectId().toHexString(), name: 'Ravi CRM', source: 'MANUAL' as const };
const crm = makeContext({ id: by.id, roles: ['CRM_MANAGER'] } as never);
const refusal = (code: string, field?: string) => expect.objectContaining({ extensions: expect.objectContaining({ code, ...(field ? { field } : {}) }) });

beforeAll(() => Promise.all([WaConnectionModel.init(), WaGroupModel.init(), WaGatewayLogModel.init(), WaCommunicationModel.init()]), 60_000);

/** Only a number linked on Baileys can create a group (whatsapp.engines.int.test.ts covers the refusal). */
const linkedOnBaileys = () => WaConnectionModel.collection.updateOne({ key: 'default' }, { $set: { engine: 'baileys' } });

const gapMs = waPictureTimings.readGapMs;
afterAll(() => {
  waPictureTimings.readGapMs = gapMs;
});

beforeEach(async () => {
  waPictureTimings.readGapMs = 0;
  Object.values(gateway).forEach((fn) => fn.mockReset().mockResolvedValue({}));
  await WaConnectionModel.collection.insertOne({ key: 'default', phone: '919800000001', session_id: 'duncit-crm', status: 'CONNECTED' });
});

describe('a group from CRM', () => {
  it('is created with the numbers typed, remembered by its JID, and written down', async () => {
    gateway.createGroup.mockResolvedValue({ id: { _serialized: JID } });
    await linkedOnBaileys();
    await expect(waGroups.create({ account_key: 'default', name: ' Lucknow Sketchers ', phones: ['+91 98000 00002', '919800000002', '919800000003'] }, by)).resolves.toEqual({ group_jid: JID, name: 'Lucknow Sketchers' });
    expect(gateway.createGroup).toHaveBeenCalledWith('duncit-crm', 'Lucknow Sketchers', ['919800000002@c.us', '919800000003@c.us']);
    expect(await WaGroupModel.findOne({ group_jid: JID }).lean()).toMatchObject({ name: 'Lucknow Sketchers', is_admin: true, accounts: [{ phone: '919800000001', is_admin: true }] });
    expect(await WaGatewayLogModel.findOne({ code: 'GROUP_CREATED' }).lean()).toBeTruthy();
    expect(await WaGroupActionModel.find().lean()).toMatchObject([{ action: 'CREATED', group_jid: JID, group_name: 'Lucknow Sketchers', people_count: 2, account_phone: '919800000001', source: 'MANUAL', initiated_by_name: 'Ravi CRM', ok: true }]);
  });

  it.each([
    ['addMembers', 'addParticipants'],
    ['removeMembers', 'removeParticipants'],
    ['promoteAdmins', 'promoteParticipants'],
    ['demoteAdmins', 'demoteParticipants'],
  ] as const)('%s reaches the gateway with WhatsApp ids', async (method, call) => {
    await expect(waGroups[method]({ account_key: 'default', group_jid: JID, phones: ['919800000002'] }, by)).resolves.toBe(true);
    expect(gateway[call]).toHaveBeenCalledWith('duncit-crm', JID, ['919800000002@c.us']);
  });

  it('renames, describes and pictures a group, keeping the cache in step', async () => {
    await WaGroupModel.create({ connection_key: 'default', group_jid: JID, name: 'Old' });
    await waGroups.rename({ account_key: 'default', group_jid: JID, text: 'New name' }, by);
    await waGroups.describe({ account_key: 'default', group_jid: JID, text: 'Sketch walks every Sunday' }, by);
    await waGroups.setPicture({ account_key: 'default', group_jid: JID, url: 'https://ik.imagekit.io/duncit/club.jpg' }, by);
    expect((await WaGroupActionModel.find().sort({ created_at: 1 }).lean()).map((row) => [row.action, row.group_name])).toEqual([['RENAMED', 'New name'], ['DESCRIBED', 'New name'], ['PICTURE_SET', 'New name']]);
    expect(gateway.setGroupSubject).toHaveBeenCalledWith('duncit-crm', JID, 'New name');
    expect(gateway.setGroupDescription).toHaveBeenCalledWith('duncit-crm', JID, 'Sketch walks every Sunday');
    expect(gateway.setGroupPicture).toHaveBeenCalledWith('duncit-crm', JID, 'https://ik.imagekit.io/duncit/club.jpg');
    expect(await WaGroupModel.findOne({ group_jid: JID }).lean()).toMatchObject({ name: 'New name', description: 'Sketch walks every Sunday' });
  });

  it('shares the invite link, and resets it into a new one', async () => {
    gateway.groupInviteLink.mockResolvedValueOnce({ inviteCode: 'AbC', inviteLink: 'https://chat.whatsapp.com/AbC' }).mockResolvedValueOnce({ inviteCode: 'XyZ' });
    await expect(waGroups.inviteLink({ account_key: 'default', group_jid: JID }, by)).resolves.toBe('https://chat.whatsapp.com/AbC');
    await expect(waGroups.resetInviteLink({ account_key: 'default', group_jid: JID }, by)).resolves.toBe('https://chat.whatsapp.com/XyZ');
    expect(gateway.revokeGroupInvite).toHaveBeenCalledWith('duncit-crm', JID);
    // Reading a link changes nothing, so only the reset is a group action.
    expect((await WaGroupActionModel.find().lean()).map((row) => row.action)).toEqual(['INVITE_RESET']);
    gateway.groupInviteLink.mockResolvedValueOnce(null);
    await expect(waGroups.inviteLink({ account_key: 'default', group_jid: JID }, by)).resolves.toBe('');
  });

  it('posts text or a picture and records it as a group message, failures too', async () => {
    gateway.sendText.mockResolvedValue({ messageId: 'wamid-1' });
    const text = await waGroups.post({ account_key: 'default', group_jid: JID, text: 'See you Sunday' }, by);
    expect(text).toMatchObject({ status: 'SENT', recipient_kind: 'GROUP', provider_message_id: 'wamid-1', trigger: 'CRM_GROUP_POST', source: 'MANUAL' });
    gateway.sendMedia.mockRejectedValue(new Error('OpenWA POST failed (500)'));
    const picture = await waGroups.post({ account_key: 'default', group_jid: JID, text: '', image_url: 'https://x/p.jpg' }, by);
    expect(gateway.sendMedia).toHaveBeenCalledWith('duncit-crm', 'image', { chatId: JID, url: 'https://x/p.jpg', caption: '' });
    expect(picture).toMatchObject({ status: 'FAILED', error: expect.stringContaining('500') });
    expect(await WaCommunicationModel.countDocuments({ destination: JID })).toBe(2);
  });

  it('reads the group as the account sees it', async () => {
    gateway.history.mockResolvedValue([
      { id: 'm1', fromMe: true, body: 'Hi all', type: 'chat', timestamp: 1_764_669_600 },
      { id: 'm2', fromMe: false, body: '', type: 'image', senderPhone: '919800000009', contact: { pushName: 'Asha' }, media: { mimetype: 'image/jpeg' } },
    ]);
    await expect(waGroups.history({ account_key: 'default', group_jid: JID }, 500)).resolves.toEqual([
      { id: 'm1', from_me: true, author: '919800000001', author_name: '', text: 'Hi all', kind: 'chat', has_media: false, sent_at: new Date(1_764_669_600_000).toISOString() },
      { id: 'm2', from_me: false, author: '919800000009', author_name: 'Asha', text: '', kind: 'image', has_media: true, sent_at: null },
    ]);
    expect(gateway.history).toHaveBeenCalledWith('duncit-crm', JID, 100);
  });
});

describe('a refusal the gateway client raises', () => {
  it('is worded as what WhatsApp answered, like any other gateway failure', async () => {
    gateway.setGroupSubject.mockRejectedValue(new GraphQLError('OpenWA PUT failed (403): not an admin', { extensions: { code: 'BAD_GATEWAY' } }));

    await expect(waGroups.rename({ account_key: 'default', group_jid: JID, text: 'N' }, by)).rejects.toMatchObject({
      message: 'WhatsApp refused: OpenWA PUT failed (403): not an admin',
      extensions: { code: 'BAD_GATEWAY' },
    });
  });
});

describe('a change WhatsApp refuses before the group exists', () => {
  it('is logged under the name typed, as there is no JID yet', async () => {
    await linkedOnBaileys();
    gateway.createGroup.mockRejectedValue(new Error('OpenWA POST failed (500): boom'));

    await expect(waGroups.create({ account_key: 'default', name: 'Sketchers', phones: ['919800000002'] }, by)).rejects.toEqual(refusal('BAD_GATEWAY'));

    expect(await WaGatewayLogModel.findOne({ level: 'ERROR' }).lean()).toMatchObject({ message: 'A group change failed (GROUP_CREATED) on Sketchers.' });
  });
});

describe('a group or community picture', () => {
  const ref = { account_key: 'default', group_jid: JID, url: 'https://server.example.test/media/dp.png' };
  const picture = (file: string) => `https://pps.example.test/v/${file}.jpg?oh=x`;
  const unconfirmed = () => WaGatewayLogModel.countDocuments({ code: 'GROUP_PICTURE_UNCONFIRMED' });

  it('is reported set once WhatsApp shows another one', async () => {
    gateway.profilePicture.mockResolvedValueOnce(picture('old')).mockResolvedValueOnce(picture('new'));

    await expect(waGroups.setPicture(ref, by)).resolves.toBe(true);

    expect(gateway.profilePicture).toHaveBeenCalledWith('duncit-crm', JID);
    expect(await unconfirmed()).toBe(0);
    expect(await WaGroupActionModel.find().lean()).toMatchObject([{ action: 'PICTURE_SET', ok: true }]);
  });

  it('fails with its own words when WhatsApp keeps the old one, and is written down as failed', async () => {
    gateway.profilePicture.mockResolvedValue(picture('old'));

    await expect(waGroups.setPicture(ref, by)).rejects.toMatchObject({
      message: expect.stringMatching(/^WhatsApp accepted the picture, but the group still shows the previous one/),
      extensions: { code: 'BAD_GATEWAY', reason: 'PICTURE_NOT_CHANGED' },
    });
    expect(await WaGroupActionModel.find().lean()).toMatchObject([{ action: 'PICTURE_SET', ok: false, error: expect.stringContaining('previous one') }]);
    expect(await WaGatewayLogModel.findOne({ level: 'ERROR' }).lean()).toMatchObject({ message: `A group change failed (GROUP_PICTURE_SET) on ${JID}.` });
  });

  it('is accepted but logged as unconfirmed when it cannot be read back', async () => {
    gateway.profilePicture.mockRejectedValue(new Error('OpenWA GET failed (500)'));

    await expect(waGroups.setPicture(ref, by)).resolves.toBe(true);

    expect(await unconfirmed()).toBe(1);
  });

  it('names what the gateway answered when the write is refused', async () => {
    gateway.profilePicture.mockResolvedValue(picture('old'));
    gateway.setGroupPicture.mockRejectedValue(new Error('OpenWA PUT failed (400): The picture must be a PNG, JPEG or WebP image'));

    await expect(waGroups.setPicture(ref, by)).rejects.toMatchObject({
      message: 'WhatsApp refused: OpenWA PUT failed (400): The picture must be a PNG, JPEG or WebP image',
      extensions: { code: 'BAD_GATEWAY' },
    });
  });
});

describe('what is refused', () => {
  it.each([
    ['a number that is no number', { account_key: 'default', group_jid: JID, phones: ['12'] }, 'phones'],
    ['a chat that is not a group', { account_key: 'default', group_jid: '919800000002@c.us', phones: ['919800000002'] }, undefined],
    ['nobody to add', { account_key: 'default', group_jid: JID, phones: [] }, undefined],
    ['an account nobody linked', { account_key: 'nobody', group_jid: JID, phones: ['919800000002'] }, 'account_key'],
  ])('%s', async (_what, input, field) => {
    await expect(waGroups.addMembers(input, by)).rejects.toEqual(refusal('BAD_USER_INPUT', field));
    expect(gateway.addParticipants).not.toHaveBeenCalled();
  });

  it('a disconnected account, a picture that is not https, and an empty post', async () => {
    await expect(waGroups.setPicture({ account_key: 'default', group_jid: JID, url: 'http://x/p.jpg' }, by)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(waGroups.post({ account_key: 'default', group_jid: JID }, by)).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await WaConnectionModel.collection.updateOne({ key: 'default' }, { $set: { status: 'DISCONNECTED' } });
    await expect(waGroups.rename({ account_key: 'default', group_jid: JID, text: 'X' }, by)).rejects.toEqual(refusal('BAD_USER_INPUT', 'account_key'));
  });

  it('says what WhatsApp answered when it refuses, and writes it down', async () => {
    gateway.removeParticipants.mockRejectedValue(new Error('OpenWA DELETE failed (403): not an admin'));
    await expect(waGroups.removeMembers({ account_key: 'default', group_jid: JID, phones: ['919800000002'] }, by)).rejects.toEqual(refusal('BAD_GATEWAY'));
    expect(await WaGatewayLogModel.countDocuments({ level: 'ERROR' })).toBe(1);
    expect(await WaGroupActionModel.find().lean()).toMatchObject([{ action: 'MEMBERS_REMOVED', ok: false, error: expect.stringContaining('not an admin'), people_count: 1 }]);
  });
});

describe('who may', () => {
  it('lets CRM writers in through the API, recorded by name, and nobody else', async () => {
    gateway.sendText.mockResolvedValue({ id: 'wamid-2' });
    await expect(waGroupsResolvers.Mutation.waPostToGroup({}, { input: { account_key: 'default', group_jid: JID, text: 'Hello' } }, crm)).resolves.toMatchObject({ status: 'SENT', initiated_by_name: 'Ravi CRM' });
    gateway.history.mockResolvedValue([]);
    await expect(waGroupsResolvers.Query.waGroupHistory({}, { input: { account_key: 'default', group_jid: JID } }, crm)).resolves.toEqual([]);
    gateway.groupInviteLink.mockResolvedValue({ inviteLink: 'https://chat.whatsapp.com/Q' });
    await expect(waGroupsResolvers.Query.waGroupInviteLink({}, { input: { account_key: 'default', group_jid: JID } }, crm)).resolves.toBe('https://chat.whatsapp.com/Q');
    const member = makeContext({ id: new Types.ObjectId().toHexString(), roles: ['USER'] } as never);
    for (const call of Object.values(waGroupsResolvers.Mutation)) await expect(call({}, { input: {} }, member)).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(waGroupsResolvers.Query.waGroupHistory({}, { input: {} }, makeContext(null))).rejects.toEqual(refusal('UNAUTHENTICATED'));
  });

  it('answers each mutation through the API for a CRM writer', async () => {
    gateway.createGroup.mockResolvedValue({ gid: JID });
    await linkedOnBaileys();
    const ref = { account_key: 'default', group_jid: JID };
    const members = { ...ref, phones: ['919800000002'] };
    const M = waGroupsResolvers.Mutation;
    await expect(M.waCreateGroup({}, { input: { account_key: 'default', name: 'G', phones: ['919800000002'] } }, crm)).resolves.toEqual({ group_jid: JID, name: 'G' });
    await expect(M.waAddGroupMembers({}, { input: members }, crm)).resolves.toBe(true);
    await expect(M.waRemoveGroupMembers({}, { input: members }, crm)).resolves.toBe(true);
    await expect(M.waPromoteGroupAdmins({}, { input: members }, crm)).resolves.toBe(true);
    await expect(M.waDemoteGroupAdmins({}, { input: members }, crm)).resolves.toBe(true);
    await expect(M.waRenameGroup({}, { input: { ...ref, text: 'N' } }, crm)).resolves.toBe(true);
    await expect(M.waSetGroupDescription({}, { input: { ...ref, text: 'D' } }, crm)).resolves.toBe(true);
    await expect(M.waSetGroupPicture({}, { input: { ...ref, url: 'https://x/p.jpg' } }, crm)).resolves.toBe(true);
    gateway.groupInviteLink.mockResolvedValue({ inviteCode: 'N' });
    await expect(M.waResetGroupInviteLink({}, { input: ref }, crm)).resolves.toBe('https://chat.whatsapp.com/N');
  });
});
