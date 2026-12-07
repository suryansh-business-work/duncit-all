/**
 * Channel management calls, with Slack faked at the wire (outboundFetch) so the
 * real gateway builds each request: the right method, verb and payload, the
 * fallbacks when Slack's reply leaves a field out, cursor paging for members,
 * and Slack's refusals surfacing as actionable errors naming the scope.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { outboundFetch } from '@utils/outboundFetch';
import {
  archiveChannel,
  channelInfo,
  channelMemberIds,
  createChannel,
  deleteMessage,
  inviteToChannel,
  messagePermalink,
  removeFromChannel,
  renameChannel,
  setChannelPurpose,
  setChannelTopic,
  updateMessage,
  userIdByEmail,
} from '../../slack.admin.gateway';

const mockEnv = getRuntimeEnvValue as jest.Mock;
const mockFetch = outboundFetch as jest.Mock;

const reply = (body: unknown) => ({ status: 200, json: async () => body, headers: { get: () => null } });
const queue = (...bodies: unknown[]) => {
  for (const body of bodies) mockFetch.mockResolvedValueOnce(reply(body));
};
const urlOf = (call: number): string => mockFetch.mock.calls[call][1];
const initOf = (call: number): any => mockFetch.mock.calls[call][2];
const bodyOf = (call: number): any => JSON.parse(initOf(call).body);

beforeEach(() => {
  mockEnv.mockReset();
  mockFetch.mockReset();
  mockEnv.mockResolvedValue('xoxb-test');
});

const CHANNEL = { id: 'C0123ABCD', name: 'ops', is_private: true, is_member: true, num_members: 4, topic: { value: 'Ops' } };

describe('messagePermalink', () => {
  it('GETs chat.getPermalink with the message ts and returns the link', async () => {
    queue({ ok: true, permalink: 'https://duncit.slack.com/archives/C0123ABCD/p1' });
    await expect(messagePermalink('C0123ABCD', '1723545600.001200')).resolves.toBe('https://duncit.slack.com/archives/C0123ABCD/p1');
    expect(urlOf(0)).toBe('https://slack.com/api/chat.getPermalink?channel=C0123ABCD&message_ts=1723545600.001200');
    expect(initOf(0).method).toBe('GET');
    expect(initOf(0).headers.Authorization).toBe('Bearer xoxb-test');
  });

  it('returns an empty link when Slack sends none', async () => {
    queue({ ok: true });
    await expect(messagePermalink('C0123ABCD', '1.1')).resolves.toBe('');
  });
});

describe('createChannel', () => {
  it('POSTs conversations.create and maps the channel', async () => {
    queue({ ok: true, channel: CHANNEL });
    await expect(createChannel('ops', true)).resolves.toEqual({
      id: 'C0123ABCD',
      name: 'ops',
      is_private: true,
      is_member: true,
      num_members: 4,
      topic: 'Ops',
    });
    expect(urlOf(0)).toBe('https://slack.com/api/conversations.create');
    expect(initOf(0).method).toBe('POST');
    expect(bodyOf(0)).toEqual({ name: 'ops', is_private: true });
  });

  it('maps a reply without a channel to a blank channel', async () => {
    queue({ ok: true });
    await expect(createChannel('ops', false)).resolves.toMatchObject({ id: '', name: '', is_private: false });
  });

  it('names the scopes a refused create needs', async () => {
    queue({ ok: false, error: 'missing_scope' });
    const err = (await createChannel('ops', false).catch((error) => error)) as GraphQLError;
    expect(err).toBeInstanceOf(GraphQLError);
    expect(err.message).toContain('needs the scope channels:manage, groups:write');
  });

  it('passes Slack refusals like name_taken through', async () => {
    queue({ ok: false, error: 'name_taken' });
    await expect(createChannel('ops', false)).rejects.toThrow('Slack rejected conversations.create: name_taken.');
  });
});

describe('channelInfo / renameChannel / inviteToChannel fall back to the asked-for id', () => {
  it('channelInfo asks for the member count and maps the reply', async () => {
    queue({ ok: true, channel: CHANNEL }, { ok: true });
    await expect(channelInfo('C0123ABCD')).resolves.toMatchObject({ id: 'C0123ABCD', num_members: 4 });
    expect(urlOf(0)).toBe('https://slack.com/api/conversations.info?channel=C0123ABCD&include_num_members=true');
    await expect(channelInfo('C9999999')).resolves.toMatchObject({ id: 'C9999999', name: '' });
  });

  it('renameChannel posts the new name', async () => {
    queue({ ok: true, channel: { ...CHANNEL, name: 'ops-2' } }, { ok: true });
    await expect(renameChannel('C0123ABCD', 'ops-2')).resolves.toMatchObject({ name: 'ops-2' });
    expect(bodyOf(0)).toEqual({ channel: 'C0123ABCD', name: 'ops-2' });
    await expect(renameChannel('C0123ABCD', 'x')).resolves.toMatchObject({ id: 'C0123ABCD' });
  });

  it('inviteToChannel joins the invitees into one comma string', async () => {
    queue({ ok: true, channel: CHANNEL }, { ok: true });
    await expect(inviteToChannel('C0123ABCD', ['U1111111', 'U2222222'])).resolves.toMatchObject({ id: 'C0123ABCD' });
    expect(urlOf(0)).toBe('https://slack.com/api/conversations.invite');
    expect(bodyOf(0)).toEqual({ channel: 'C0123ABCD', users: 'U1111111,U2222222' });
    await expect(inviteToChannel('C7777777', ['U1111111'])).resolves.toMatchObject({ id: 'C7777777' });
  });
});

describe('fire-and-confirm calls post the right method and payload', () => {
  it.each([
    ['conversations.setTopic', () => setChannelTopic('C0123ABCD', 'Hi'), { channel: 'C0123ABCD', topic: 'Hi' }],
    ['conversations.setPurpose', () => setChannelPurpose('C0123ABCD', 'Why'), { channel: 'C0123ABCD', purpose: 'Why' }],
    ['conversations.archive', () => archiveChannel('C0123ABCD'), { channel: 'C0123ABCD' }],
    ['conversations.kick', () => removeFromChannel('C0123ABCD', 'U1111111'), { channel: 'C0123ABCD', user: 'U1111111' }],
    ['chat.update', () => updateMessage('C0123ABCD', '1.2', 'new'), { channel: 'C0123ABCD', ts: '1.2', text: 'new' }],
    ['chat.delete', () => deleteMessage('C0123ABCD', '1.2'), { channel: 'C0123ABCD', ts: '1.2' }],
  ])('%s', async (method, call, body) => {
    queue({ ok: true });
    await expect(call()).resolves.toBeUndefined();
    expect(urlOf(0)).toBe(`https://slack.com/api/${method}`);
    expect(bodyOf(0)).toEqual(body);
  });

  it('surfaces a refusal such as not_in_channel', async () => {
    queue({ ok: false, error: 'not_in_channel' });
    await expect(removeFromChannel('C0123ABCD', 'U1111111')).rejects.toThrow('Slack rejected conversations.kick: not_in_channel.');
  });
});

describe('channelMemberIds', () => {
  it('follows the cursor until Slack stops sending one', async () => {
    queue(
      { ok: true, members: ['U1', 'U2'], response_metadata: { next_cursor: 'abc' } },
      { ok: true, members: ['U3'], response_metadata: { next_cursor: '' } }
    );
    await expect(channelMemberIds('C0123ABCD')).resolves.toEqual(['U1', 'U2', 'U3']);
    expect(urlOf(0)).toBe('https://slack.com/api/conversations.members?channel=C0123ABCD&limit=200');
    expect(urlOf(1)).toBe('https://slack.com/api/conversations.members?channel=C0123ABCD&limit=200&cursor=abc');
  });

  it('treats a reply with no members and no metadata as the last, empty page', async () => {
    queue({ ok: true });
    await expect(channelMemberIds('C0123ABCD')).resolves.toEqual([]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('stops at the page cap even if Slack keeps sending cursors', async () => {
    mockFetch.mockImplementation(async () => reply({ ok: true, members: ['U1'], response_metadata: { next_cursor: 'more' } }));
    const ids = await channelMemberIds('C0123ABCD');
    expect(mockFetch).toHaveBeenCalledTimes(25);
    expect(ids).toHaveLength(25);
  });
});

describe('userIdByEmail', () => {
  it('returns the member id for an email', async () => {
    queue({ ok: true, user: { id: 'U0123ABCD' } });
    await expect(userIdByEmail('a@duncit.com')).resolves.toBe('U0123ABCD');
    expect(urlOf(0)).toBe('https://slack.com/api/users.lookupByEmail?email=a%40duncit.com');
  });

  it('returns empty when the reply has no user', async () => {
    queue({ ok: true });
    await expect(userIdByEmail('a@duncit.com')).resolves.toBe('');
  });

  it('rejects with users_not_found when nobody uses the address', async () => {
    queue({ ok: false, error: 'users_not_found' });
    await expect(userIdByEmail('x@duncit.com')).rejects.toThrow('users_not_found');
  });

  it('refuses before calling Slack when no bot token is configured', async () => {
    mockEnv.mockResolvedValue('');
    await expect(userIdByEmail('a@duncit.com')).rejects.toThrow('Slack is not configured');
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
