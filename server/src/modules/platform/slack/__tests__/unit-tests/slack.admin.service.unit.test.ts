/**
 * slackAdminService checks every input against Slack's own rules BEFORE a call
 * is made, so a person or an MCP client gets a field-level BAD_USER_INPUT, then
 * calls the admin gateway, logs who asked, and returns the channel with its
 * archive link. The gateway and the workspace lookups are mocked here.
 */
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../slack.gateway', () => ({
  listChannels: jest.fn(),
  listUsers: jest.fn(),
  teamInfo: jest.fn(),
}));
jest.mock('../../slack.admin.gateway', () => ({
  createChannel: jest.fn(),
  channelInfo: jest.fn(),
  renameChannel: jest.fn(),
  setChannelTopic: jest.fn(),
  setChannelPurpose: jest.fn(),
  archiveChannel: jest.fn(),
  inviteToChannel: jest.fn(),
  removeFromChannel: jest.fn(),
  channelMemberIds: jest.fn(),
  userIdByEmail: jest.fn(),
  messagePermalink: jest.fn(),
  updateMessage: jest.fn(),
  deleteMessage: jest.fn(),
}));

import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { listChannels, listUsers, teamInfo } from '../../slack.gateway';
import * as admin from '../../slack.admin.gateway';
import { slackAdminService } from '../../slack.admin.service';

const m = <T>(fn: T) => fn as unknown as jest.Mock;
const info = m(logs.server.info);

const CID = 'C0123ABCD';
const UID = 'U0123ABCD';
const TS = '1723545600.001200';
const channel = (over: Record<string, unknown> = {}) => ({
  id: CID,
  name: 'ops',
  is_private: false,
  is_member: false,
  num_members: 3,
  topic: 'old topic',
  ...over,
});
const user = (id: string, name: string, is_bot = false) => [id, { id, name, real_name: name, avatar: `${id}.png`, is_bot }] as const;

/** Resolve a promise expected to fail with BAD_USER_INPUT and return its message. */
const badInput = async (p: Promise<unknown>): Promise<string> => {
  const err = (await p.then(
    () => {
      throw new Error('expected a rejection');
    },
    (error) => error
  )) as GraphQLError;
  expect(err).toBeInstanceOf(GraphQLError);
  expect(err.extensions.code).toBe('BAD_USER_INPUT');
  return err.message;
};

beforeEach(() => {
  jest.clearAllMocks();
  m(teamInfo).mockResolvedValue({ id: 'T1', name: 'Duncit', domain: 'duncit', url: 'https://duncit.slack.com/' });
  m(listChannels).mockResolvedValue([channel({ id: 'C9999999', name: 'general' })]);
  m(admin.channelInfo).mockResolvedValue(channel());
});

describe('create', () => {
  it('normalises the name, creates the channel, sets topic and purpose, and logs the actor', async () => {
    m(admin.createChannel).mockResolvedValue(channel({ name: 'new-ops', topic: '' }));
    const out = await slackAdminService.create({ name: '  New-Ops ', is_private: true, topic: ' Hello ', purpose: 'Why' }, 'actor-1');
    expect(admin.createChannel).toHaveBeenCalledWith('new-ops', true);
    expect(admin.setChannelTopic).toHaveBeenCalledWith(CID, 'Hello');
    expect(admin.setChannelPurpose).toHaveBeenCalledWith(CID, 'Why');
    expect(info).toHaveBeenCalledWith('slack', 'create-channel', { channel: CID, name: 'new-ops', actor: 'actor-1' });
    // The trailing slash on the workspace URL is dropped from the archive link.
    expect(out).toMatchObject({ id: CID, topic: 'Hello', is_member: true, link: `https://duncit.slack.com/archives/${CID}` });
  });

  it('creates a public channel with no topic or purpose, keeping the channel topic', async () => {
    m(admin.createChannel).mockResolvedValue(channel({ topic: 'from slack' }));
    const out = await slackAdminService.create({ name: 'ops', is_private: null, topic: null }, 'a');
    expect(admin.createChannel).toHaveBeenCalledWith('ops', false);
    expect(admin.setChannelTopic).not.toHaveBeenCalled();
    expect(admin.setChannelPurpose).not.toHaveBeenCalled();
    expect(out.topic).toBe('from slack');
  });

  it('refuses a name that already exists, without creating anything', async () => {
    expect(await badInput(slackAdminService.create({ name: 'general' }, 'a'))).toBe('#general already exists.');
    expect(admin.createChannel).not.toHaveBeenCalled();
  });

  it.each([['bad name!'], [''], ['-leading'], ['a'.repeat(81)]])('refuses the channel name %j', async (name) => {
    expect(await badInput(slackAdminService.create({ name }, 'a'))).toContain('lowercase letters, numbers, hyphens and underscores');
    expect(listChannels).not.toHaveBeenCalled();
  });

  it('refuses a missing input as a bad name', async () => {
    expect(await badInput(slackAdminService.create(undefined as never, 'a'))).toContain('lowercase letters');
  });

  it('accepts a topic of exactly 250 characters and refuses 251', async () => {
    m(admin.createChannel).mockResolvedValue(channel());
    await expect(slackAdminService.create({ name: 'ops-x', topic: 't'.repeat(250) }, 'a')).resolves.toBeDefined();
    expect(await badInput(slackAdminService.create({ name: 'ops-x', purpose: 'p'.repeat(251) }, 'a'))).toBe(
      'The purpose can be at most 250 characters.'
    );
  });
});

describe('info and the archive link', () => {
  it('returns the channel with its link', async () => {
    m(teamInfo).mockResolvedValue({ url: 'https://duncit.slack.com' });
    await expect(slackAdminService.info(` ${CID} `)).resolves.toMatchObject({ id: CID, link: `https://duncit.slack.com/archives/${CID}` });
    expect(admin.channelInfo).toHaveBeenCalledWith(CID);
  });

  it('leaves the link empty when the workspace URL is unknown', async () => {
    m(teamInfo).mockResolvedValue({ url: '' });
    await expect(slackAdminService.info(CID)).resolves.toMatchObject({ link: '' });
  });

  it.each([['D0123ABCD'], ['c0123abcd'], ['C123'], [null]])('refuses the channel id %j', async (id) => {
    expect(await badInput(slackAdminService.info(id as string))).toBe('A Slack channel ID looks like C0123ABCD.');
    expect(admin.channelInfo).not.toHaveBeenCalled();
  });

  it('accepts a private G… id', async () => {
    await expect(slackAdminService.info('G0123ABCD')).resolves.toBeDefined();
  });
});

describe('rename / setTopic / setPurpose / archive', () => {
  it('renames with a validated name and logs', async () => {
    m(admin.renameChannel).mockResolvedValue(channel({ name: 'ops-2' }));
    await expect(slackAdminService.rename(CID, 'OPS-2', 'a1')).resolves.toMatchObject({ name: 'ops-2' });
    expect(admin.renameChannel).toHaveBeenCalledWith(CID, 'ops-2');
    expect(info).toHaveBeenCalledWith('slack', 'rename-channel', { channel: CID, actor: 'a1' });
  });

  it('refuses a bad new name before calling Slack', async () => {
    await badInput(slackAdminService.rename(CID, 'Bad Name', 'a1'));
    expect(admin.renameChannel).not.toHaveBeenCalled();
  });

  it('sets the topic then re-reads the channel', async () => {
    await expect(slackAdminService.setTopic(CID, ' T ', 'a1')).resolves.toMatchObject({ id: CID });
    expect(admin.setChannelTopic).toHaveBeenCalledWith(CID, 'T');
    expect(admin.channelInfo).toHaveBeenCalledWith(CID);
    expect(info).toHaveBeenCalledWith('slack', 'set-topic', { channel: CID, actor: 'a1' });
  });

  it('refuses an over-long topic', async () => {
    expect(await badInput(slackAdminService.setTopic(CID, 'x'.repeat(251), 'a1'))).toBe('The topic can be at most 250 characters.');
    expect(admin.setChannelTopic).not.toHaveBeenCalled();
  });

  it('sets the purpose then re-reads the channel', async () => {
    await expect(slackAdminService.setPurpose(CID, 'P', 'a1')).resolves.toMatchObject({ id: CID });
    expect(admin.setChannelPurpose).toHaveBeenCalledWith(CID, 'P');
    expect(info).toHaveBeenCalledWith('slack', 'set-purpose', { channel: CID, actor: 'a1' });
  });

  it('archives and logs', async () => {
    await expect(slackAdminService.archive(CID, 'a1')).resolves.toBe(true);
    expect(admin.archiveChannel).toHaveBeenCalledWith(CID);
    expect(info).toHaveBeenCalledWith('slack', 'archive-channel', { channel: CID, actor: 'a1' });
  });

  it('does not archive a malformed id', async () => {
    await badInput(slackAdminService.archive('nope', 'a1'));
    expect(admin.archiveChannel).not.toHaveBeenCalled();
  });
});

describe('members and users', () => {
  it('names each member from the directory, falling back to the bare id', async () => {
    m(admin.channelMemberIds).mockResolvedValue([UID, 'U7777777']);
    m(listUsers).mockResolvedValue(new Map([user(UID, 'Asha', false)]));
    await expect(slackAdminService.members(CID)).resolves.toEqual([
      { id: UID, name: 'Asha', avatar: `${UID}.png`, is_bot: false },
      { id: 'U7777777', name: 'U7777777', avatar: '', is_bot: false },
    ]);
  });

  it('lists people first, then bots, each alphabetically', async () => {
    m(listUsers).mockResolvedValue(new Map([user('U3', 'zed-bot', true), user('U1', 'Mira'), user('U4', 'alpha-bot', true), user('U2', 'Aman')]));
    const names = (await slackAdminService.users()).map((u) => u.name);
    expect(names).toEqual(['Aman', 'Mira', 'alpha-bot', 'zed-bot']);
  });
});

describe('invite', () => {
  beforeEach(() => m(admin.inviteToChannel).mockResolvedValue(channel()));

  it('invites ids and resolved emails together, deduplicated, and logs the count', async () => {
    m(admin.userIdByEmail).mockResolvedValue(UID);
    const out = await slackAdminService.invite(CID, { user_ids: [UID, ' U7777777 '], emails: [' Asha@Duncit.com '] }, 'a1');
    expect(admin.userIdByEmail).toHaveBeenCalledWith('asha@duncit.com');
    expect(admin.inviteToChannel).toHaveBeenCalledWith(CID, [UID, 'U7777777']);
    expect(info).toHaveBeenCalledWith('slack', 'invite', { channel: CID, count: 2, actor: 'a1' });
    expect(out.link).toBe(`https://duncit.slack.com/archives/${CID}`);
  });

  it('invites by email alone when no ids are given', async () => {
    m(admin.userIdByEmail).mockResolvedValue(UID);
    await slackAdminService.invite(CID, { user_ids: null, emails: ['a@duncit.com'] }, 'a1');
    expect(admin.inviteToChannel).toHaveBeenCalledWith(CID, [UID]);
  });

  it.each([['B0123ABCD'], [null]])('refuses the member id %j', async (id) => {
    expect(await badInput(slackAdminService.invite(CID, { user_ids: [id as string] }, 'a1'))).toBe(
      'A Slack member ID looks like U0123ABCD.'
    );
    expect(admin.inviteToChannel).not.toHaveBeenCalled();
  });

  it.each([['not-an-email'], [null]])('refuses the address %j', async (email) => {
    const message = await badInput(slackAdminService.invite(CID, { emails: [email as string] }, 'a1'));
    expect(message).toMatch(/^".*" is not an email address\.$/);
    expect(admin.userIdByEmail).not.toHaveBeenCalled();
  });

  it('names the address nobody in the workspace uses, whether Slack errors or returns no id', async () => {
    m(admin.userIdByEmail).mockRejectedValueOnce(new Error('users_not_found'));
    expect(await badInput(slackAdminService.invite(CID, { emails: ['x@duncit.com'] }, 'a1'))).toBe(
      'Nobody in the Slack workspace uses x@duncit.com.'
    );
    m(admin.userIdByEmail).mockResolvedValueOnce('');
    await badInput(slackAdminService.invite(CID, { emails: ['y@duncit.com'] }, 'a1'));
    expect(admin.inviteToChannel).not.toHaveBeenCalled();
  });

  it('stops at the first unknown address without looking up the rest', async () => {
    m(admin.userIdByEmail).mockResolvedValueOnce('');
    await badInput(slackAdminService.invite(CID, { emails: ['x@duncit.com', 'y@duncit.com'] }, 'a1'));
    expect(admin.userIdByEmail).toHaveBeenCalledTimes(1);
  });

  it('refuses an empty invite, including a missing input', async () => {
    expect(await badInput(slackAdminService.invite(CID, {}, 'a1'))).toBe('Add at least one person to invite.');
    await badInput(slackAdminService.invite(CID, undefined as never, 'a1'));
  });

  it('allows 100 people and refuses 101', async () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `U${String(i).padStart(7, '0')}`);
    await expect(slackAdminService.invite(CID, { user_ids: ids(100) }, 'a1')).resolves.toBeDefined();
    expect(await badInput(slackAdminService.invite(CID, { user_ids: ids(101) }, 'a1'))).toBe('Invite at most 100 people at a time.');
    expect(admin.inviteToChannel).toHaveBeenCalledTimes(1);
  });

  it('refuses a bad channel id before any lookup', async () => {
    await badInput(slackAdminService.invite('x', { emails: ['a@duncit.com'] }, 'a1'));
    expect(admin.userIdByEmail).not.toHaveBeenCalled();
  });
});

describe('remove', () => {
  it('removes a validated member and logs', async () => {
    await expect(slackAdminService.remove(CID, UID, 'a1')).resolves.toBe(true);
    expect(admin.removeFromChannel).toHaveBeenCalledWith(CID, UID);
    expect(info).toHaveBeenCalledWith('slack', 'remove-member', { channel: CID, actor: 'a1' });
  });

  it('refuses a malformed member id', async () => {
    await badInput(slackAdminService.remove(CID, 'nobody', 'a1'));
    expect(admin.removeFromChannel).not.toHaveBeenCalled();
  });
});

describe('messages', () => {
  it('returns a permalink for a valid ts', async () => {
    m(admin.messagePermalink).mockResolvedValue('https://link');
    await expect(slackAdminService.permalink(CID, ` ${TS} `)).resolves.toBe('https://link');
    expect(admin.messagePermalink).toHaveBeenCalledWith(CID, TS);
  });

  it.each([['abc'], ['1723545600'], ['12345678.1'], [null]])('refuses the ts %j', async (ts) => {
    expect(await badInput(slackAdminService.permalink(CID, ts as string))).toBe('A Slack message ts looks like 1723545600.001200.');
  });

  it('updates a message with trimmed text and logs', async () => {
    await expect(slackAdminService.updateMessage(CID, TS, ' new text ', 'a1')).resolves.toBe(true);
    expect(admin.updateMessage).toHaveBeenCalledWith(CID, TS, 'new text');
    expect(info).toHaveBeenCalledWith('slack', 'update-message', { channel: CID, actor: 'a1' });
  });

  it.each([['   '], [null]])('refuses blank new text %j', async (text) => {
    expect(await badInput(slackAdminService.updateMessage(CID, TS, text as string, 'a1'))).toBe('Write the new text of the message.');
    expect(admin.updateMessage).not.toHaveBeenCalled();
  });

  it('deletes a message and logs', async () => {
    await expect(slackAdminService.deleteMessage(CID, TS, 'a1')).resolves.toBe(true);
    expect(admin.deleteMessage).toHaveBeenCalledWith(CID, TS);
    expect(info).toHaveBeenCalledWith('slack', 'delete-message', { channel: CID, actor: 'a1' });
  });

  it('does not delete with a malformed ts', async () => {
    await badInput(slackAdminService.deleteMessage(CID, 'x', 'a1'));
    expect(admin.deleteMessage).not.toHaveBeenCalled();
  });
});
