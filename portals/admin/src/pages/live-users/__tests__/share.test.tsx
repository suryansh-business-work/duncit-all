import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../__tests__/testkit';
import { CREATE_LIVE_DASHBOARD_LINK, LIVE_DASHBOARD_LINKS, REVOKE_LIVE_DASHBOARD_LINK } from '../documents';
import ShareLinkDialog from '../share/ShareLinkDialog';
import ShareLiveLinkButton from '../share/ShareLiveLinkButton';
import { linkFixture } from './fixtures';

const session = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useUserData: () => ({ user: { user_id: 'u-1', roles: session.roles }, loading: false }),
}));

beforeEach(() => {
  session.roles = ['SUPER_ADMIN'];
});

const filter = { range: 'LAST_7_DAYS' as const, country: 'India', state: null, location_id: null, platform: null };
const listMock = (links = [linkFixture()]): MockedResponse => ({ request: { query: LIVE_DASHBOARD_LINKS }, result: { data: { liveDashboardLinks: links } } });
const createMock = (result: MockedResponse['result'] | undefined, error?: Error): MockedResponse => ({
  request: {
    query: CREATE_LIVE_DASHBOARD_LINK,
    variables: { input: { label: 'Office TV', access: 'SIGNED_IN', password: null, expires_in_days: 30, filter } },
  },
  ...(error ? { error } : { result }),
});

const open = (mocks: MockedResponse[], onCopy = vi.fn()) => {
  renderWithProviders(<ShareLinkDialog open onClose={vi.fn()} filter={filter} onCopy={onCopy} />, { mocks });
  return onCopy;
};

describe('ShareLinkDialog', () => {
  it('makes a link with the filters on screen and offers its short and full forms to copy', async () => {
    const made = linkFixture({ id: 'link-2', access: 'SIGNED_IN' });
    const onCopy = open([listMock([]), createMock({ data: { createLiveDashboardLink: made } }), listMock([made])]);
    expect(await screen.findByTestId('live-links-empty')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('live-link-label'), { target: { value: '  Office TV ' } });
    fireEvent.click(screen.getByTestId('live-link-submit'));
    expect(await screen.findByTestId('live-link-result')).toBeInTheDocument();
    expect(screen.getByTestId('live-link-short')).toHaveValue('https://duncit.com/s/abc');
    fireEvent.click(screen.getByTestId('live-link-copy-short'));
    expect(onCopy).toHaveBeenCalledWith('https://duncit.com/s/abc');
    fireEvent.click(within(screen.getByTestId('live-link-result')).getByTestId('live-link-copy-full'));
    expect(onCopy).toHaveBeenCalledWith('https://admin.duncit.com/live/tok-1');
    expect(await screen.findByTestId('live-link-row-link-2')).toBeInTheDocument();
  });

  it('says when the short link could not be made, and keeps the full one', async () => {
    open([listMock([]), createMock({ data: { createLiveDashboardLink: linkFixture({ short_url: null }) } }), listMock()]);
    fireEvent.change(await screen.findByTestId('live-link-label'), { target: { value: 'Office TV' } });
    fireEvent.click(screen.getByTestId('live-link-submit'));
    expect(await screen.findByText(/short link could not be made/)).toBeInTheDocument();
    expect(screen.getByTestId('live-link-full')).toHaveValue('https://admin.duncit.com/live/tok-1');
  });

  it('keeps the form and says so when the server refuses', async () => {
    open([listMock([]), createMock(undefined, new Error('FORBIDDEN'))]);
    fireEvent.change(await screen.findByTestId('live-link-label'), { target: { value: 'Office TV' } });
    fireEvent.click(screen.getByTestId('live-link-submit'));
    expect(await screen.findByTestId('live-link-error')).toHaveTextContent('The link could not be made. Try again.');
    expect(screen.getByTestId('live-link-form')).toBeInTheDocument();
  });

  it('sends the password only for a password link', async () => {
    const made = linkFixture({ id: 'link-3' });
    open([
      listMock([]),
      {
        request: {
          query: CREATE_LIVE_DASHBOARD_LINK,
          variables: { input: { label: 'Office TV', access: 'PASSWORD', password: 'office-tv-1', expires_in_days: 30, filter } },
        },
        result: { data: { createLiveDashboardLink: made } },
      },
      listMock([made]),
    ]);
    fireEvent.change(await screen.findByTestId('live-link-label'), { target: { value: 'Office TV' } });
    fireEvent.click(within(screen.getByTestId('live-link-access-PASSWORD')).getByRole('radio'));
    fireEvent.change(screen.getByTestId('live-link-password'), { target: { value: 'office-tv-1' } });
    fireEvent.change(screen.getByTestId('live-link-confirm'), { target: { value: 'office-tv-1' } });
    fireEvent.click(screen.getByTestId('live-link-submit'));
    expect(await screen.findByTestId('live-link-result')).toBeInTheDocument();
  });

  it('offers "anyone with the link" to a Super Admin only', async () => {
    open([listMock([])]);
    expect(await screen.findByTestId('live-link-access-PUBLIC')).toBeInTheDocument();
  });
});

describe('ShareLinksList', () => {
  it('revokes a link after asking, and copies an active one', async () => {
    const link = linkFixture();
    const onCopy = open([
      listMock([link, linkFixture({ id: 'link-old', label: 'Old', state: 'EXPIRED' })]),
      { request: { query: REVOKE_LIVE_DASHBOARD_LINK, variables: { id: 'link-1' } }, result: { data: { revokeLiveDashboardLink: { ...link, state: 'REVOKED' } } } },
    ]);
    const row = within(await screen.findByTestId('live-link-row-link-1'));
    expect(row.getByText(/Anyone with the password · 3 views/)).toBeInTheDocument();
    expect(within(screen.getByTestId('live-link-row-link-old')).getByTestId('live-link-revoke-link-old')).toBeDisabled();
    fireEvent.click(row.getByTestId('live-link-copy-link-1'));
    expect(onCopy).toHaveBeenCalledWith('https://duncit.com/s/abc');
    fireEvent.click(row.getByTestId('live-link-revoke-link-1'));
    expect(await screen.findByText(/Every screen using "Office TV" stops/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(within(screen.getByTestId('live-link-row-link-1')).getByText('Revoked')).toBeInTheDocument());
  });

  it('keeps the link when the revoke is cancelled', async () => {
    open([listMock()]);
    fireEvent.click(await screen.findByTestId('live-link-revoke-link-1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText(/Every screen using "Office TV" stops/)).toBeNull());
    expect(within(screen.getByTestId('live-link-row-link-1')).getByText('Active')).toBeInTheDocument();
  });

  it('copies the full link of a row whose short link was never made', async () => {
    const onCopy = open([listMock([linkFixture({ short_url: null })])]);
    fireEvent.click(await screen.findByTestId('live-link-copy-link-1'));
    expect(onCopy).toHaveBeenCalledWith('https://admin.duncit.com/live/tok-1');
  });

  it('says when a revoke fails, and when the list cannot load', async () => {
    const { unmount } = renderWithProviders(<ShareLinkDialog open onClose={vi.fn()} filter={filter} onCopy={vi.fn()} />, {
      mocks: [listMock(), { request: { query: REVOKE_LIVE_DASHBOARD_LINK, variables: { id: 'link-1' } }, result: { errors: [new GraphQLError('No such link.')] } }],
    });
    fireEvent.click(await screen.findByTestId('live-link-revoke-link-1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(await screen.findByTestId('live-revoke-failed')).toBeInTheDocument();
    unmount();
    open([{ request: { query: LIVE_DASHBOARD_LINKS }, error: new Error('down') }]);
    expect(await screen.findByText(/dashboard could not load/)).toBeInTheDocument();
  });
});

describe('ShareLiveLinkButton', () => {
  it('opens the share dialog from User Management, without "anyone" for other roles, and closes it', async () => {
    session.roles = ['CITY_ADMIN'];
    renderWithProviders(<ShareLiveLinkButton />, { mocks: [listMock([])] });
    fireEvent.click(screen.getByTestId('admin-users-share-live'));
    expect(await screen.findByTestId('live-share-dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('live-link-access-PUBLIC')).toBeNull();
    fireEvent.click(screen.getByTestId('live-share-close'));
    await waitFor(() => expect(screen.queryByTestId('live-share-dialog')).toBeNull());
  });
});
