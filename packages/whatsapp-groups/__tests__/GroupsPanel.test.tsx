import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import type { DocumentNode } from 'graphql';
import { renderWithProviders } from './testkit';
import { columnValue } from './table-stub';
import WaGroups from '../src/GroupsPanel';
import * as Q from '../src/queries';

const m = vi.hoisted(() => ({ confirm: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('./table-stub')).StubTable }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), useConfirm: () => m.confirm, notifySuccess: m.success, notifyError: m.error }));

const ACCOUNT = { __typename: 'WaConnection', id: 'default', status: 'CONNECTED', phone: '919800000001', name: 'Duncit Lucknow', is_linked: true, last_error: null, connected_at: null };
const SECOND = { ...ACCOUNT, id: 'b2', phone: '919800000009', name: null };
const GROUP = { __typename: 'WaGroup', id: 'g1', group_jid: '120363000000000011@g.us', name: 'Sketchers', community_name: 'Lucknow', members_count: 40, is_announce: true, is_admin: true, description: 'Sundays' };
const UNNAMED = { ...GROUP, id: 'g2', group_jid: '120363000000000012@g.us', name: '', community_name: null, is_announce: false, description: null };
const REF = { account_key: 'default', group_jid: GROUP.group_jid };

const any = () => true;
const reply = (query: DocumentNode, data: Record<string, unknown> | null, variables: (vars: Record<string, unknown>) => boolean = any, errors?: GraphQLError[]): MockedResponse => ({
  request: { query, variables },
  result: errors ? { errors } : { data: data ?? {} },
  maxUsageCount: 10,
});
const accounts = (rows: unknown[]) => reply(Q.WA_GROUP_ACCOUNTS, { waAccounts: rows });
const groups = reply(Q.WA_GROUPS, { waGroups: { __typename: 'WaGroupPage', items: [GROUP, UNNAMED], total: 2 } });
const history = reply(Q.WA_GROUP_HISTORY, {
  waGroupHistory: [
    { __typename: 'WaGroupMessage', id: 'h1', from_me: true, author: '919800000001', author_name: '', text: 'Hi all', kind: 'chat', has_media: false, sent_at: '2026-12-01T06:00:00.000Z' },
    { __typename: 'WaGroupMessage', id: 'h2', from_me: false, author: '919800000002', author_name: '', text: '', kind: 'image', has_media: true, sent_at: null },
  ],
});
const input = (expected: Record<string, unknown>) => (vars: Record<string, unknown>) => JSON.stringify(vars.input) === JSON.stringify(expected);

beforeEach(() => {
  m.confirm.mockReset().mockResolvedValue(true);
  m.success.mockReset();
  m.error.mockReset();
});

async function openDrawer(extra: MockedResponse[] = []) {
  renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT]), groups, history, ...extra] });
  fireEvent.click(await screen.findByRole('button', { name: `open-${GROUP.id}` }));
  return screen.findByTestId('wa-hub-group-drawer');
}

describe('the groups of a linked number', () => {
  it('says where to link a number when none is connected', async () => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([{ ...ACCOUNT, status: 'DISCONNECTED' }])] });
    expect(await screen.findByText(/No linked number is connected/)).toBeInTheDocument();
  });

  it('lists the groups of the number picked, names first and announce-only marked', async () => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT, SECOND]), groups] });
    await screen.findByTestId(`row-${GROUP.id}`);
    expect(columnValue('name', UNNAMED)).toBe(UNNAMED.group_jid);
    expect(columnValue('is_announce', GROUP)).toBe('Yes');
    expect(columnValue('is_announce', UNNAMED)).toBe('');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Linked number' }));
    fireEvent.click(await screen.findByRole('option', { name: '+919800000009' }));
    await screen.findByTestId(`row-${GROUP.id}`);
  });
});

describe('a new group', () => {
  const open = async (extra: MockedResponse[], list: MockedResponse = groups) => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT]), list, ...extra] });
    fireEvent.click(await screen.findByTestId('wa-hub-new-group'));
    return screen.findByTestId('wa-hub-create-form');
  };

  it('asks for a name and real numbers, then creates it from the number picked', async () => {
    const create = vi.fn(() => ({ data: { waCreateGroup: { __typename: 'WaCreatedGroup', group_jid: 'x@g.us', name: 'New' } } }));
    const listed = vi.fn(() => groups.result);
    const form = await open([{ request: { query: Q.WA_CREATE_GROUP, variables: input({ account_key: 'default', name: 'New', phones: ['+91 98000 00002', '919800000003'] }) }, result: create }], { ...groups, result: listed });
    fireEvent.submit(form);
    expect(await within(form).findAllByText('This is needed.')).toHaveLength(2);
    fireEvent.change(within(form).getByLabelText(/Numbers/), { target: { value: 'abc' } });
    fireEvent.submit(form);
    expect(await within(form).findByText('Each line needs one number with its country code.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText(/Group name/), { target: { value: ' New ' } });
    fireEvent.change(within(form).getByLabelText(/Numbers/), { target: { value: '+91 98000 00002\n\n919800000003' } });
    fireEvent.submit(form);
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(m.success).toHaveBeenCalledWith('Group created.');
    await waitFor(() => expect(listed).toHaveBeenCalledTimes(2));
  });

  it('says why WhatsApp refused, and can be closed', async () => {
    const form = await open([reply(Q.WA_CREATE_GROUP, null, any, [new GraphQLError('WhatsApp refused: not allowed')])]);
    fireEvent.change(within(form).getByLabelText(/Group name/), { target: { value: 'New' } });
    fireEvent.change(within(form).getByLabelText(/Numbers/), { target: { value: '919800000002' } });
    fireEvent.submit(form);
    await waitFor(() => expect(m.error).toHaveBeenCalledWith('It did not work: WhatsApp refused: not allowed'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('wa-hub-create-form')).not.toBeInTheDocument());
  });
});

describe('one group', () => {
  it('shows what was said lately, from Duncit or a member', async () => {
    const drawer = await openDrawer();
    expect(await within(drawer).findByText('Hi all')).toBeInTheDocument();
    expect(within(drawer).getByText('image')).toBeInTheDocument();
    expect(within(drawer).getByText(/^919800000002 ·/)).toBeInTheDocument();
  });

  it('posts, and says when the post itself failed', async () => {
    const post = (status: string) => reply(Q.WA_POST_TO_GROUP, { waPostToGroup: { __typename: 'WhatsappCommunication', id: 'p', status, error: status === 'FAILED' ? 'OpenWA POST failed (500)' : '' } }, input({ ...REF, text: 'See you', image_url: '' }));
    const drawer = await openDrawer([post('FAILED')]);
    const form = within(drawer).getByTestId('wa-hub-post-form');
    fireEvent.submit(form);
    expect(await within(form).findByText('This is needed.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Picture (https address)'), { target: { value: 'http://x/p.jpg' } });
    fireEvent.submit(form);
    expect(await within(form).findByText('Use an https:// address.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Picture (https address)'), { target: { value: '' } });
    fireEvent.change(within(form).getByLabelText('Message'), { target: { value: 'See you' } });
    fireEvent.submit(form);
    await waitFor(() => expect(m.error).toHaveBeenCalledWith('It did not work: OpenWA POST failed (500)'));
    // Refused: the words stay, to be sent again.
    expect(within(form).getByLabelText('Message')).toHaveValue('See you');
  });

  it('keeps the post when the request itself fails, and clears it once sent', async () => {
    const row = { __typename: 'WhatsappCommunication', id: 'p', status: 'SENT', error: '' };
    const refused = reply(Q.WA_POST_TO_GROUP, null, input({ ...REF, text: 'Lost', image_url: '' }), [new GraphQLError('Gateway down')]);
    const sent = reply(Q.WA_POST_TO_GROUP, { waPostToGroup: row }, input({ ...REF, text: 'See you', image_url: '' }));
    const drawer = await openDrawer([refused, sent]);
    const form = within(drawer).getByTestId('wa-hub-post-form');
    const message = within(form).getByLabelText('Message');

    fireEvent.change(message, { target: { value: 'Lost' } });
    fireEvent.submit(form);
    await waitFor(() => expect(m.error).toHaveBeenCalledWith('It did not work: Gateway down'));
    expect(message).toHaveValue('Lost');

    fireEvent.change(message, { target: { value: 'See you' } });
    fireEvent.submit(form);
    await waitFor(() => expect(message).toHaveValue(''));
    expect(m.success).toHaveBeenCalledTimes(1);
  });

  it('adds, promotes and demotes people, and asks before taking anyone out', async () => {
    const phones = { ...REF, phones: ['919800000002'] };
    const calls = { add: vi.fn(() => ({ data: { waAddGroupMembers: true } })), remove: vi.fn(() => ({ data: { waRemoveGroupMembers: true } })), promote: vi.fn(() => ({ data: { waPromoteGroupAdmins: true } })), demote: vi.fn(() => ({ data: { waDemoteGroupAdmins: true } })) };
    const drawer = await openDrawer([
      { request: { query: Q.WA_ADD_MEMBERS, variables: input(phones) }, result: calls.add },
      { request: { query: Q.WA_REMOVE_MEMBERS, variables: input(phones) }, result: calls.remove },
      { request: { query: Q.WA_PROMOTE_ADMINS, variables: input(phones) }, result: calls.promote },
      { request: { query: Q.WA_DEMOTE_ADMINS, variables: input(phones) }, result: calls.demote },
    ]);
    const people = within(drawer).getByTestId('wa-hub-people-form');
    fireEvent.click(within(people).getByTestId('wa-hub-people-add'));
    expect(await within(people).findByText('This is needed.')).toBeInTheDocument();
    fireEvent.change(within(people).getByLabelText(/Numbers/), { target: { value: '919800000002' } });
    m.confirm.mockResolvedValueOnce(false);
    fireEvent.click(within(people).getByTestId('wa-hub-people-remove'));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: 'These people leave the group on WhatsApp at once.' })));
    expect(calls.remove).not.toHaveBeenCalled();
    for (const action of ['add', 'remove', 'promote', 'demote'] as const) {
      fireEvent.click(within(people).getByTestId(`wa-hub-people-${action}`));
      await waitFor(() => expect(calls[action]).toHaveBeenCalled());
    }
    expect(m.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: 'These people stop being group admins at once.' }));
    expect(m.success).toHaveBeenCalledWith('Done.');
  });

  it('renames it, describes it, sets its picture, and says why a change failed', async () => {
    const rename = vi.fn(() => ({ data: { waRenameGroup: true } }));
    const drawer = await openDrawer([
      { request: { query: Q.WA_RENAME_GROUP, variables: input({ ...REF, text: 'Sketch Walkers' }) }, result: rename },
      reply(Q.WA_SET_GROUP_DESCRIPTION, null, any, [new GraphQLError('WhatsApp refused: not an admin')]),
      reply(Q.WA_SET_GROUP_PICTURE, { waSetGroupPicture: true }, input({ ...REF, url: 'https://x/p.jpg' })),
    ]);
    const renameForm = within(drawer).getByTestId('wa-hub-rename');
    fireEvent.change(within(renameForm).getByLabelText('Group name'), { target: { value: '' } });
    fireEvent.submit(renameForm);
    expect(await within(renameForm).findByText('This is needed.')).toBeInTheDocument();
    fireEvent.change(within(renameForm).getByLabelText('Group name'), { target: { value: 'x'.repeat(101) } });
    fireEvent.submit(renameForm);
    expect(await within(renameForm).findByText('Keep it under 100 characters.')).toBeInTheDocument();
    fireEvent.change(within(renameForm).getByLabelText('Group name'), { target: { value: ' Sketch Walkers ' } });
    fireEvent.submit(renameForm);
    await waitFor(() => expect(rename).toHaveBeenCalled());
    fireEvent.submit(within(drawer).getByTestId('wa-hub-describe'));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith('It did not work: WhatsApp refused: not an admin'));
    const picture = within(drawer).getByTestId('wa-hub-picture');
    fireEvent.submit(picture);
    expect(await within(picture).findByText('Use an https:// address.')).toBeInTheDocument();
    fireEvent.change(within(picture).getByLabelText('Group picture (https address)'), { target: { value: 'https://x/p.jpg' } });
    fireEvent.submit(picture);
    await waitFor(() => expect(m.success).toHaveBeenCalledTimes(2));
  });

  it('shows the invite link, resets it after asking, and says when it cannot be read', async () => {
    const drawer = await openDrawer([reply(Q.WA_GROUP_INVITE_LINK, { waGroupInviteLink: 'https://chat.whatsapp.com/AbC' }), reply(Q.WA_RESET_INVITE, { waResetGroupInviteLink: 'https://chat.whatsapp.com/XyZ' })]);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Show invite link' }));
    expect(await within(drawer).findByTestId('wa-hub-invite-link')).toHaveTextContent('https://chat.whatsapp.com/AbC');
    m.confirm.mockResolvedValueOnce(false);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Reset invite link' }));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: 'The current invite link stops working at once.' })));
    expect(within(drawer).getByTestId('wa-hub-invite-link')).toHaveTextContent('AbC');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Reset invite link' }));
    await waitFor(() => expect(within(drawer).getByTestId('wa-hub-invite-link')).toHaveTextContent('https://chat.whatsapp.com/XyZ'));
  });

  it('says why the invite link and the history could not be read, and closes', async () => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT]), groups, reply(Q.WA_GROUP_HISTORY, null, any, [new GraphQLError('Not connected')]), reply(Q.WA_GROUP_INVITE_LINK, null, any, [new GraphQLError('Not connected')])] });
    fireEvent.click(await screen.findByRole('button', { name: `open-${UNNAMED.id}` }));
    const drawer = await screen.findByTestId('wa-hub-group-drawer');
    expect(await within(drawer).findByText('Not connected')).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Show invite link' }));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith('It did not work: Not connected'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('wa-hub-group-drawer')).not.toBeInTheDocument());
  });

  it('says when a group has nothing to show', async () => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT]), groups, reply(Q.WA_GROUP_HISTORY, { waGroupHistory: [] })] });
    fireEvent.click(await screen.findByRole('button', { name: `open-${GROUP.id}` }));
    expect(await screen.findByText('No messages to show.')).toBeInTheDocument();
  });

  it('shows an empty link and an empty list when the server answers nothing', async () => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT]), groups, history, reply(Q.WA_GROUP_INVITE_LINK, { waGroupInviteLink: null }), reply(Q.WA_RENAME_GROUP, null)] });
    fireEvent.click(await screen.findByRole('button', { name: `open-${GROUP.id}` }));
    const drawer = await screen.findByTestId('wa-hub-group-drawer');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Show invite link' }));
    expect(await within(drawer).findByTestId('wa-hub-invite-link')).toHaveTextContent('');
    fireEvent.submit(within(drawer).getByTestId('wa-hub-rename'));
    await waitFor(() => expect(m.success).toHaveBeenCalled());
  });
});

describe('a number with no groups answer', () => {
  it('lists nothing rather than breaking', async () => {
    renderWithProviders(<WaGroups />, { mocks: [accounts([ACCOUNT]), reply(Q.WA_GROUPS, { waGroups: null })] });
    expect(await screen.findByText('Nothing in this period.')).toBeInTheDocument();
  });
});
