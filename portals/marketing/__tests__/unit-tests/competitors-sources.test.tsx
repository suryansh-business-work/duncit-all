import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { accountsMock, addSourceMock, groupsMock, makeSource, NO_METRICS, removeSourceMock, updateSourceMock, type Asked } from '../mocks/competitors.mock';

const dates = vi.hoisted(() => ({ formatDateTime: (date: Date | string) => `at ${new Date(date).toISOString().slice(0, 16)}` }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => dates }));
const dialogs = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogs.notify, useConfirm: () => dialogs.confirm }));

import SourcesPanel from '../../src/pages/competitors/detail/SourcesPanel';
import type { Owner, Source } from '../../src/pages/competitors/types';

/** The accounts and links a competitor, or our own side of a business, is read from. */

const onChanged = vi.fn();
const panel = (sources: Source[], mocks: MockedResponse[] = [], owner: Owner = 'COMPETITOR') =>
  renderWithProviders(<SourcesPanel owner={owner} ownerId={owner === 'OWN' ? 'b1' : 'c1'} sources={sources} onChanged={onChanged} />, { mocks });
const card = () => within(screen.getByTestId('source-card'));

beforeEach(() => {
  vi.clearAllMocks();
  dialogs.confirm.mockResolvedValue(true);
});

describe('one account', () => {
  it('says what it is, how it was read and when, and only what was measured', () => {
    panel([makeSource()]);
    expect(screen.getByText('Instagram')).toBeInTheDocument();
    expect(screen.getByText('From the network’s own API · Last read at 2026-11-30T06:00')).toBeInTheDocument();
    expect(screen.getByText('Read')).toBeInTheDocument();
    expect(card().getByRole('link', { name: 'Misfits India' })).toHaveAttribute('href', 'https://www.instagram.com/misfits/');
    const figures = within(screen.getByTestId('source-figures'));
    expect(figures.getAllByRole('term').map((term) => term.textContent)).toEqual(['Followers', 'Engagement rate (%)']);
    expect(figures.getAllByRole('definition').map((value) => value.textContent)).toEqual(['12,400', '3.3']);
    expect(card().queryByText('Found on its site')).not.toBeInTheDocument();
  });

  it('that was never read says so, and shows no figure', () => {
    panel([makeSource({ status: 'NEW', read_by: null, last_synced_at: null, metrics: NO_METRICS, origin: 'FOUND', message: 'It is read at the next sync.' })]);
    // Once as its status, once in place of when it was read.
    expect(screen.getAllByText('Not read yet')).toHaveLength(2);
    expect(screen.queryByTestId('source-figures')).not.toBeInTheDocument();
    expect(card().getByText('Found on its site')).toBeInTheDocument();
    expect(card().getByText('It is read at the next sync.')).toBeInTheDocument();
  });

  it('is called by our name for it, else its own name, else its handle, else its address', () => {
    const nameless = { profile: { name: '', bio: '' } };
    panel([
      makeSource({ id: '1', label: 'Main account' }),
      makeSource({ id: '2' }),
      makeSource({ id: '3', ...nameless }),
      makeSource({ id: '4', ...nameless, handle: '' }),
      makeSource({ id: '5', ...nameless, handle: '', label: 'Footballers', url: '120@g.us', kind: 'WHATSAPP_GROUP' }),
    ]);
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Main account', 'Misfits India', 'misfits', 'https://www.instagram.com/misfits/']);
    // A group has no address to open.
    expect(screen.getByText('Footballers')).toBeInTheDocument();
  });

  it('a website has its checks, said aloud as there or missing', () => {
    panel([
      makeSource({
        kind: 'WEBSITE',
        url: 'https://misfits.net.in/',
        checks: [
          { key: 'https', passed: true },
          { key: 'pricing', passed: false },
          { key: 'llms_txt', passed: true },
        ],
      }),
    ]);
    expect(card().getByLabelText('Secure (https): there')).toHaveTextContent('Secure (https)');
    expect(card().getByLabelText('Prices page: missing')).toHaveTextContent('Prices page');
    // A check this console does not know yet is shown by its own name.
    expect(card().getByLabelText('llms_txt: there')).toHaveTextContent('llms_txt');
  });

  it.each([
    ['PARTIAL', 'Read in part'],
    ['UNREADABLE', 'Cannot be read'],
    ['FAILED', 'Failed'],
  ] as const)('%s reads "%s"', (status, label) => {
    panel([makeSource({ status })]);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('reading one or not', () => {
  it.each([
    [true, false],
    [false, true],
  ])('is switched from %s to %s', async (is_active, next) => {
    const asked: Asked = [];
    panel([makeSource({ is_active })], [updateSourceMock(makeSource({ is_active: next }), { asked })]);
    const toggle = card().getByRole('switch', { name: 'Read this' });
    expect(toggle).toHaveProperty('checked', is_active);
    fireEvent.click(toggle);
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Saved', 'success'));
    expect(asked).toEqual([{ id: 'src1', input: { is_active: next } }]);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('is refused with the reason, and nothing is read again', async () => {
    panel([makeSource()], [updateSourceMock(undefined, { failWith: 'Access denied' })]);
    fireEvent.click(card().getByRole('switch', { name: 'Read this' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Access denied', 'error'));
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('taking one off', () => {
  it('asks first, saying what goes with it', async () => {
    const asked: Asked = [];
    panel([makeSource()], [removeSourceMock({ asked })]);
    fireEvent.click(card().getByRole('button', { name: 'Remove Misfits India' }));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Removed', 'success'));
    expect(dialogs.confirm).toHaveBeenCalledExactlyOnceWith({ title: 'Remove Misfits India?', message: 'What was read from it is deleted. It is not added again by itself.', confirmLabel: 'Remove', destructive: true });
    expect(asked).toEqual([{ id: 'src1' }]);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('does nothing when that is not confirmed', async () => {
    const asked: Asked = [];
    dialogs.confirm.mockResolvedValue(false);
    panel([makeSource()], [removeSourceMock({ asked })]);
    fireEvent.click(screen.getByTestId('remove-source'));
    await waitFor(() => expect(dialogs.confirm).toHaveBeenCalledTimes(1));
    expect(asked).toEqual([]);
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('adding one', () => {
  const add = async (sources: Source[], mocks: MockedResponse[], owner: Owner = 'COMPETITOR') => {
    panel(sources, mocks, owner);
    fireEvent.click(screen.getByTestId('add-source'));
    return within(await screen.findByRole('dialog', { name: 'Add account or link' }));
  };
  type Form = Awaited<ReturnType<typeof add>>;
  const way = async (form: Form, name: string) => {
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'What to add' }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
  };
  const ways = async (form: Form) => {
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'What to add' }));
    return within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
  };

  it('is suggested when there is none, in the words of whose it is', () => {
    const { unmount } = panel([]);
    const empty = within(screen.getByTestId('sources-empty'));
    expect(empty.getByText('No accounts or links yet')).toBeInTheDocument();
    expect(empty.getByText('Add its Instagram, YouTube, website, a WhatsApp group or any reference link.')).toBeInTheDocument();
    unmount();
    panel([makeSource()], [], 'OWN');
    expect(screen.queryByTestId('sources-empty')).not.toBeInTheDocument();
    expect(screen.getByText('Our own accounts in this business. Duncit’s score is made from these.')).toBeInTheDocument();
  });

  it('a link is recognised from its address', async () => {
    const asked: Asked = [];
    const form = await add([], [addSourceMock(undefined, { asked })]);
    expect(await ways(form)).toEqual(['A link or account name', 'A WhatsApp group']);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(form.getByRole('combobox', { name: 'Network' })).toHaveTextContent('Recognise from the address');
    fireEvent.change(form.getByRole('textbox', { name: 'Link or account name' }), { target: { value: ' https://misfits.net.in ' } });
    fireEvent.change(form.getByRole('textbox', { name: 'Our name for it (optional)' }), { target: { value: 'Main site' } });
    fireEvent.click(form.getByTestId('source-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('Added. It is read at the next sync.', 'success'));
    expect(asked).toEqual([{ input: { competitor_id: 'c1', label: 'Main site', link: 'https://misfits.net.in', kind: null } }]);
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('a name alone needs its network, and no network offers a WhatsApp group', async () => {
    const asked: Asked = [];
    const form = await add([], [addSourceMock(undefined, { asked })]);
    fireEvent.click(form.getByTestId('source-submit'));
    expect(await form.findByText('Paste a link, or type the account’s name.')).toBeInTheDocument();
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'Network' }));
    const networks = within(await screen.findByRole('listbox'));
    expect(networks.queryByRole('option', { name: 'WhatsApp group' })).not.toBeInTheDocument();
    fireEvent.click(networks.getByRole('option', { name: 'Telegram' }));
    fireEvent.change(form.getByRole('textbox', { name: 'Link or account name' }), { target: { value: 'misfits' } });
    fireEvent.click(form.getByTestId('source-submit'));
    await waitFor(() => expect(asked).toEqual([{ input: { competitor_id: 'c1', label: '', link: 'misfits', kind: 'TELEGRAM' } }]));
  });

  it('a WhatsApp group is searched for as it is typed, and picked', async () => {
    const asked: Asked = [];
    const searched: Asked = [];
    const form = await add([], [groupsMock(undefined, { asked: searched }), addSourceMock(undefined, { asked })]);
    await way(form, 'A WhatsApp group');
    expect(form.queryByRole('textbox', { name: 'Link or account name' })).not.toBeInTheDocument();
    fireEvent.click(form.getByTestId('source-submit'));
    expect(await form.findByText('Pick a group.')).toBeInTheDocument();
    const group = form.getByRole('combobox', { name: 'WhatsApp group' });
    fireEvent.change(group, { target: { value: 'foot' } });
    await waitFor(() => expect(searched).toEqual([{ search: '' }, { search: 'foot' }]));
    fireEvent.click(await screen.findByRole('option', { name: 'Lucknow footballers (1,240 members)' }));
    expect(group).toHaveValue('Lucknow footballers (1,240 members)');
    // Picking one is not typing: nothing more is searched for.
    expect(searched).toHaveLength(2);
    await waitFor(() => expect(form.queryByText('Pick a group.')).not.toBeInTheDocument());
    fireEvent.click(form.getByTestId('source-submit'));
    await waitFor(() => expect(asked).toEqual([{ input: { competitor_id: 'c1', label: '', whatsapp_group_jid: '1@g.us' } }]));
  });

  it('a group that was picked may be taken back', async () => {
    const form = await add([], [groupsMock()]);
    await way(form, 'A WhatsApp group');
    const group = form.getByRole('combobox', { name: 'WhatsApp group' });
    fireEvent.mouseDown(group);
    fireEvent.click(await screen.findByRole('option', { name: 'Lucknow runners (88 members)' }));
    fireEvent.click(form.getByTitle('Clear'));
    fireEvent.click(form.getByTestId('source-submit'));
    expect(await form.findByText('Pick a group.')).toBeInTheDocument();
  });

  it('says there is no group, and where groups come from', async () => {
    const form = await add([], [groupsMock([])]);
    await way(form, 'A WhatsApp group');
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'WhatsApp group' }));
    expect(await screen.findByText('No groups found. Extract the groups in CRM › WhatsApp first.')).toBeInTheDocument();
  });

  it('says why the groups could not be read', async () => {
    const form = await add([], [groupsMock([], { failWith: 'No number is linked' })]);
    await way(form, 'A WhatsApp group');
    expect(await form.findByRole('alert')).toHaveTextContent('No number is linked');
  });

  it('our own side may take one of the connected accounts', async () => {
    const asked: Asked = [];
    const form = await add([makeSource()], [accountsMock(), addSourceMock(undefined, { asked })], 'OWN');
    expect(await ways(form)).toEqual(['A link or account name', 'A WhatsApp group', 'One of our connected accounts']);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'One of our connected accounts' }));
    fireEvent.click(form.getByTestId('source-submit'));
    expect(await form.findByText('Pick an account.')).toBeInTheDocument();
    const account = form.getByRole('combobox', { name: 'Connected account' });
    fireEvent.mouseDown(account);
    // An account with no name goes by its handle.
    const accounts = (await screen.findByRole('option', { name: 'YouTube · @duncit' })).closest('[role="listbox"]') as HTMLElement;
    expect(within(accounts).getAllByRole('option').map((option) => option.textContent)).toEqual(['Instagram · Duncit', 'YouTube · @duncit']);
    fireEvent.click(within(accounts).getByRole('option', { name: 'YouTube · @duncit' }));
    fireEvent.click(form.getByTestId('source-submit'));
    await waitFor(() => expect(asked).toEqual([{ input: { business_id: 'b1', label: '', social_account_id: 'acc2' } }]));
  });

  it('an account that was picked may be taken back', async () => {
    const form = await add([], [accountsMock()], 'OWN');
    await way(form, 'One of our connected accounts');
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'Connected account' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Instagram · Duncit' }));
    fireEvent.click(form.getByTitle('Clear'));
    fireEvent.click(form.getByTestId('source-submit'));
    expect(await form.findByText('Pick an account.')).toBeInTheDocument();
  });

  it('says there is no connected account', async () => {
    const form = await add([], [accountsMock([])], 'OWN');
    await way(form, 'One of our connected accounts');
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'Connected account' }));
    expect(await screen.findByText('No connected accounts')).toBeInTheDocument();
  });

  it('says why the connected accounts could not be read', async () => {
    const form = await add([], [accountsMock([], { failWith: 'Access denied' })], 'OWN');
    await way(form, 'One of our connected accounts');
    expect(await form.findByRole('alert')).toHaveTextContent('Access denied');
  });

  it('keeps what was typed when it is refused, and can be cancelled', async () => {
    const form = await add([], [addSourceMock(undefined, { failWith: 'That account is already here' })]);
    fireEvent.change(form.getByRole('textbox', { name: 'Link or account name' }), { target: { value: 'misfits.net.in' } });
    fireEvent.click(form.getByTestId('source-submit'));
    await waitFor(() => expect(dialogs.notify).toHaveBeenCalledWith('That account is already here', 'error'));
    expect(form.getByRole('textbox', { name: 'Link or account name' })).toHaveValue('misfits.net.in');
    expect(onChanged).not.toHaveBeenCalled();
    fireEvent.click(form.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('never sends a group that is no longer shown as picked', async () => {
    const asked: Asked = [];
    const form = await add([], [groupsMock(), addSourceMock(undefined, { asked })]);
    await way(form, 'A WhatsApp group');
    fireEvent.mouseDown(form.getByRole('combobox', { name: 'WhatsApp group' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Lucknow runners (88 members)' }));
    await way(form, 'A link or account name');
    await way(form, 'A WhatsApp group');
    expect(await form.findByRole('combobox', { name: 'WhatsApp group' })).toHaveValue('');
    fireEvent.click(form.getByTestId('source-submit'));
    expect(await form.findByText('Pick a group.')).toBeInTheDocument();
    expect(asked).toEqual([]);
  });
});
