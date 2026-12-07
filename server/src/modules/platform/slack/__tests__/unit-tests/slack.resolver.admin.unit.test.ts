/**
 * Channel management resolvers: only SUPER_ADMIN and COMMUNICATIONS_MANAGER may
 * call them (Tech and Tests keep only the channel-picker reads), the service is
 * never reached on a refusal, and every write hands the service the signed-in
 * user's id as the actor — never anything from the arguments.
 */
import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';

jest.mock('../../slack.service', () => ({ slackService: {} }));
jest.mock('../../slack.admin.service', () => ({
  slackAdminService: {
    info: jest.fn().mockResolvedValue('info'),
    members: jest.fn().mockResolvedValue('members'),
    users: jest.fn().mockResolvedValue('users'),
    permalink: jest.fn().mockResolvedValue('permalink'),
    create: jest.fn().mockResolvedValue('create'),
    rename: jest.fn().mockResolvedValue('rename'),
    setTopic: jest.fn().mockResolvedValue('setTopic'),
    setPurpose: jest.fn().mockResolvedValue('setPurpose'),
    archive: jest.fn().mockResolvedValue('archive'),
    invite: jest.fn().mockResolvedValue('invite'),
    remove: jest.fn().mockResolvedValue('remove'),
    updateMessage: jest.fn().mockResolvedValue('updateMessage'),
    deleteMessage: jest.fn().mockResolvedValue('deleteMessage'),
  },
}));

import { slackResolvers } from '../../slack.resolver';
import { slackAdminService } from '../../slack.admin.service';

const ctx = (roles: string[] | null, id = 'actor-9'): GraphQLContext =>
  ({ user: roles ? { id, roles } : null }) as unknown as GraphQLContext;

const C = 'C0123ABCD';
const TS = '1723545600.001200';
const input = { name: 'ops' };
const invitees = { user_ids: ['U0123ABCD'], emails: ['a@duncit.com'] };

type Case = [string, (c: GraphQLContext) => unknown, keyof typeof slackAdminService, unknown[]];

const QUERIES: Case[] = [
  ['slackChannelInfo', (c) => slackResolvers.Query.slackChannelInfo({}, { channel: C }, c), 'info', [C]],
  ['slackChannelMembers', (c) => slackResolvers.Query.slackChannelMembers({}, { channel: C }, c), 'members', [C]],
  ['slackUsers', (c) => slackResolvers.Query.slackUsers({}, {}, c), 'users', []],
  ['slackMessagePermalink', (c) => slackResolvers.Query.slackMessagePermalink({}, { channel: C, ts: TS }, c), 'permalink', [C, TS]],
];

const MUTATIONS: Case[] = [
  ['createSlackChannel', (c) => slackResolvers.Mutation.createSlackChannel({}, { input }, c), 'create', [input, 'actor-9']],
  ['renameSlackChannel', (c) => slackResolvers.Mutation.renameSlackChannel({}, { channel: C, name: 'x' }, c), 'rename', [C, 'x', 'actor-9']],
  ['setSlackChannelTopic', (c) => slackResolvers.Mutation.setSlackChannelTopic({}, { channel: C, topic: 't' }, c), 'setTopic', [C, 't', 'actor-9']],
  [
    'setSlackChannelPurpose',
    (c) => slackResolvers.Mutation.setSlackChannelPurpose({}, { channel: C, purpose: 'p' }, c),
    'setPurpose',
    [C, 'p', 'actor-9'],
  ],
  ['archiveSlackChannel', (c) => slackResolvers.Mutation.archiveSlackChannel({}, { channel: C }, c), 'archive', [C, 'actor-9']],
  [
    'inviteToSlackChannel',
    (c) => slackResolvers.Mutation.inviteToSlackChannel({}, { channel: C, input: invitees }, c),
    'invite',
    [C, invitees, 'actor-9'],
  ],
  [
    'removeFromSlackChannel',
    (c) => slackResolvers.Mutation.removeFromSlackChannel({}, { channel: C, user: 'U0123ABCD' }, c),
    'remove',
    [C, 'U0123ABCD', 'actor-9'],
  ],
  [
    'updateSlackMessage',
    (c) => slackResolvers.Mutation.updateSlackMessage({}, { channel: C, ts: TS, text: 'hi' }, c),
    'updateMessage',
    [C, TS, 'hi', 'actor-9'],
  ],
  ['deleteSlackMessage', (c) => slackResolvers.Mutation.deleteSlackMessage({}, { channel: C, ts: TS }, c), 'deleteMessage', [C, TS, 'actor-9']],
];

beforeEach(() => jest.clearAllMocks());

describe.each([...QUERIES, ...MUTATIONS])('%s', (_name, call, method, args) => {
  it.each([['SUPER_ADMIN'], ['COMMUNICATIONS_MANAGER']])('lets %s through with the right arguments', async (role) => {
    await expect(call(ctx([role]))).resolves.toBe(method);
    expect(slackAdminService[method]).toHaveBeenCalledWith(...args);
  });

  it.each([[['TECH_MANAGER']], [['TESTS_MANAGER']], [['SUPPORT_MANAGER']], [['USER']]])('refuses %j', (roles) => {
    expect(() => call(ctx(roles))).toThrow(expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) }));
    expect(slackAdminService[method]).not.toHaveBeenCalled();
  });

  it('refuses a signed-out caller', () => {
    expect(() => call(ctx(null))).toThrow(GraphQLError);
    expect(slackAdminService[method]).not.toHaveBeenCalled();
  });
});
