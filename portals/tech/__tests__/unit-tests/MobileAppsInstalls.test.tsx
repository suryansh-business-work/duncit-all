import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { crmApp, memberApp } from '../mocks/mobile-apps.mock';

/** Every variable the page asked a query with, so the window and refresh can be checked. */
const asked: Record<string, unknown>[] = [];
vi.mock('@apollo/client/react', async (io) => {
  const base = await (await import('../mocks/ops')).apolloOpsFactory(io);
  return {
    ...base,
    useQuery: (doc: unknown, options: { variables?: Record<string, unknown> } = {}) => {
      if (options.variables) asked.push(options.variables);
      return base.useQuery(doc as never);
    },
  };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import InstalledVersions from '../../src/pages/mobile-apps/installs';
import { notifyBlockedKey } from '../../src/pages/mobile-apps/installs/InstallsHeader';
import { notifyOutdatedSchema } from '../../src/pages/mobile-apps/installs/notify';

/** Tech › Mobile Applications › Installed versions: what people run, against the store, and the one push to the rest. */

const row = (version: string, state: string, devices: number, users: number) => ({
  __typename: 'InstalledVersionRow' as const, version, state, devices, users, last_seen_at: '2026-12-10T10:00:00.000Z',
});
const notice = (over: Record<string, unknown> = {}) => ({
  __typename: 'AppUpdateNotice' as const, id: 'n1', live_version: '1.87.1550', status: 'SENT', users: 12, delivered: 10, failed: 2, error: '',
  sent_by: 'ops@duncit.com', created_at: '2026-12-01T10:00:00.000Z', ...over,
});
const report = (over: Record<string, unknown> = {}) => ({
  __typename: 'InstalledVersions' as const,
  app: 'DUNCIT', platform: 'ANDROID', active_days: 30, devices: 40, users: 35, outdated_devices: 22, outdated_users: 20, not_reported_devices: 8, can_notify: true,
  rows: [row('1.87.1575', 'LIVE', 10, 9), row('1.86.0', 'OUTDATED', 22, 20), row('', 'NOT_REPORTED', 8, 6)],
  store: { __typename: 'MobileStorePresence' as const, configured: true, error: '', fetched_at: '2026-12-11T08:00:00.000Z', live_version: '1.87.1575', store_url: 'https://play.google.com/x' },
  recent_notices: [notice(), notice({ id: 'n2', status: 'FAILED', error: 'Expo refused', delivered: 0 }), notice({ id: 'n3', status: 'SENDING' })],
  ...over,
});
const refetch = vi.fn(() => Promise.resolve({}));
const seed = (value: unknown, extra: Record<string, unknown> = {}) => {
  ops.q.InstalledAppVersions = { data: value === undefined ? undefined : { installedAppVersions: value }, refetch, ...extra };
};
const android = () => screen.getByTestId('installs-android');

beforeEach(() => {
  resetOps();
  refetch.mockClear();
  asked.length = 0;
});

describe('installed versions', () => {
  it('shows each version against the live one, with its devices and people, on both platforms', async () => {
    seed(report());
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    const panel = android();
    expect(within(panel).getByRole('heading', { name: 'Android' })).toBeInTheDocument();
    expect(within(screen.getByTestId('installs-ios')).getByRole('heading', { name: 'iOS' })).toBeInTheDocument();
    expect(within(panel).getByText('Live on the store: 1.87.1575')).toBeInTheDocument();
    expect(panel).toHaveTextContent('40 devices and 35 people seen in the last 30 days · 20 people need to update · 8 devices run a build too old to report its version');
    const outdated = (await within(panel).findByText('1.86.0')).closest('[role="row"]') as HTMLElement;
    expect(within(outdated).getByText('Needs update')).toBeInTheDocument();
    expect(outdated).toHaveTextContent('22');
    expect(within(panel).getAllByText('Not reported').length).toBeGreaterThan(0);
    expect(within(panel).getByText('Live version')).toBeInTheDocument();
    expect(asked).toContainEqual({ app: 'DUNCIT', platform: 'ANDROID', active_days: 30 });
    expect(asked).toContainEqual({ app: 'DUNCIT', platform: 'IOS', active_days: 30 });
  });

  it('finds a version by search', async () => {
    seed(report());
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    const panel = android();
    await within(panel).findByText('1.86.0');
    fireEvent.change(within(panel).getByPlaceholderText('Search versions'), { target: { value: '1.86' } });
    await waitFor(() => expect(within(panel).queryByText('1.87.1575')).not.toBeInTheDocument());
    expect(within(panel).getByText('1.86.0')).toBeInTheDocument();
  });

  it('lists the update notices already sent, each with how it went', () => {
    seed(report());
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    const panel = android();
    expect(within(panel).getByText('1.87.1550 · 12 people · 10 delivered · Sent')).toBeInTheDocument();
    expect(within(panel).getByText('1.87.1550 · 12 people · 0 delivered · Failed')).toBeInTheDocument();
    expect(within(panel).getByText(/Expo refused/)).toBeInTheDocument();
    expect(within(panel).getByText('1.87.1550 · 12 people · 10 delivered · Sending')).toBeInTheDocument();
  });

  it('counts over the window picked, and reads the store again on request', async () => {
    seed(report());
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Seen within' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Last 90 days' }));
    await waitFor(() => expect(asked).toContainEqual({ app: 'DUNCIT', platform: 'ANDROID', active_days: 90 }));
    fireEvent.click(within(android()).getByRole('button', { name: 'Read Android again' }));
    expect(refetch).toHaveBeenCalledWith({ app: 'DUNCIT', platform: 'ANDROID', active_days: 90, refresh: true });
  });

  it('shows a placeholder while loading, the reason when it fails, and a store it could not read', () => {
    seed(undefined, { loading: true });
    const first = renderWithProviders(<InstalledVersions app={memberApp()} />);
    expect(within(android()).queryByRole('heading')).not.toBeInTheDocument();
    first.unmount();
    seed(undefined, { error: new Error('Not allowed') });
    const second = renderWithProviders(<InstalledVersions app={memberApp()} />);
    expect(within(android()).getByText('Not allowed')).toBeInTheDocument();
    second.unmount();
    seed(report({ rows: [], recent_notices: [], store: { ...report().store, error: 'Play said 401', live_version: null } }));
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    expect(within(android()).getByText('Could not read Android: Play said 401')).toBeInTheDocument();
    expect(within(android()).getByText('No live version on the store')).toBeInTheDocument();
    expect(within(android()).queryByText('Update notices sent')).not.toBeInTheDocument();
  });
});

describe('asking people to update', () => {
  const button = () => within(android()).getByTestId('notify-outdated-android');

  it('sends the notice, filled in for the app and its live version, to everyone behind', async () => {
    seed(report());
    mutation('NotifyOutdatedAppUsers').mockResolvedValueOnce({ data: { notifyOutdatedAppUsers: notice({ users: 20, delivered: 17 }) } });
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    fireEvent.click(button());
    const dialog = await screen.findByTestId('notify-outdated-dialog');
    expect(dialog).toHaveTextContent('20 people seen in the last 30 days are on a version older than 1.87.1575.');
    expect(within(dialog).getByRole('textbox', { name: /Title/ })).toHaveValue('Update Duncit');
    expect(within(dialog).getByRole('textbox', { name: /Message/ })).toHaveValue('Duncit 1.87.1575 is ready. Update now to get the latest fixes and features.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send update notice' }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Update notice sent to 20 people; 17 phones took the push.'));
    expect(mutation('NotifyOutdatedAppUsers').mock.calls[0][0].variables).toEqual({
      app: 'DUNCIT',
      platform: 'ANDROID',
      input: { title: 'Update Duncit', body: expect.stringContaining('1.87.1575'), active_days: 30, idempotency_key: expect.stringMatching(/^[\w-]{8,100}$/) },
    });
    expect(refetch).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('notify-outdated-dialog')).not.toBeInTheDocument());
  });

  it('tries a refused send again with a new key, and reports the count it meant to reach when the answer has none', async () => {
    seed(report());
    mutation('NotifyOutdatedAppUsers').mockRejectedValueOnce(new Error('Already told about 1.87.1575'));
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    fireEvent.click(button());
    const send = await screen.findByRole('button', { name: 'Send update notice' });
    fireEvent.click(send);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Already told about 1.87.1575'));
    fireEvent.click(send);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Update notice sent to 20 people; 0 phones took the push.'));
    const [first, second] = mutation('NotifyOutdatedAppUsers').mock.calls.map(([options]) => options.variables.input.idempotency_key);
    expect(first).not.toBe(second);
  });

  it('checks the text before sending, and closes without sending on cancel', async () => {
    seed(report());
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    fireEvent.click(button());
    const dialog = await screen.findByTestId('notify-outdated-dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Title/ }), { target: { value: '  ' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Message/ }), { target: { value: 'x'.repeat(241) } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send update notice' }));
    expect(await within(dialog).findByText('This is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Use at most 240 characters.')).toBeInTheDocument();
    expect(mutation('NotifyOutdatedAppUsers')).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('notify-outdated-dialog')).not.toBeInTheDocument());
  });

  it('cannot be closed while it is sending', async () => {
    seed(report());
    ops.mutLoading.NotifyOutdatedAppUsers = true;
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    fireEvent.click(button());
    const dialog = await screen.findByTestId('notify-outdated-dialog');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByTestId('notify-outdated-dialog')).toBeInTheDocument();
  });

  it('cannot be pressed for an app without push, with no live version, or with nobody behind, and says why', () => {
    seed(report({ can_notify: false }));
    const crm = renderWithProviders(<InstalledVersions app={crmApp()} />);
    expect(button()).toBeDisabled();
    expect(android()).toHaveTextContent('This application has no push notifications, so it cannot be sent an update notice.');
    crm.unmount();
    seed(report({ outdated_users: 0 }));
    renderWithProviders(<InstalledVersions app={memberApp()} />);
    expect(button()).toBeDisabled();
    expect(android()).toHaveTextContent('Everyone seen in this window is up to date.');
  });
});

describe('notifyBlockedKey and notifyOutdatedSchema', () => {
  const base = report() as never as Parameters<typeof notifyBlockedKey>[0];

  it('names the first reason a notice cannot be sent', () => {
    expect(notifyBlockedKey(base)).toBeNull();
    expect(notifyBlockedKey({ ...base, can_notify: false })).toBe('techMobile.notifyNoPush');
    expect(notifyBlockedKey({ ...base, store: { ...base.store, live_version: null } })).toBe('techMobile.notifyNoLive');
    expect(notifyBlockedKey({ ...base, outdated_users: 0 })).toBe('techMobile.notifyNoneOutdated');
  });

  it('holds the title and text to the push limits', () => {
    const schema = notifyOutdatedSchema({ required: 'required', tooLong: (max) => `max ${max}` });
    expect(schema.parse({ title: ' Update ', body: ' Now ' })).toEqual({ title: 'Update', body: 'Now' });
    expect(schema.safeParse({ title: 'x'.repeat(66), body: 'b' }).error?.issues[0].message).toBe('max 65');
    expect(schema.safeParse({ title: 't', body: '' }).error?.issues[0].message).toBe('required');
  });
});
