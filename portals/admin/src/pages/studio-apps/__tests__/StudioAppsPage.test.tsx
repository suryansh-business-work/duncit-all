import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../__tests__/testkit';
import StudioAppsPage from '../StudioAppsPage';
import { STUDIO_APPS } from '../queries';

/** What the grid stub searches for; the real grid debounces its own search box into the same field. */
const search = vi.hoisted(() => ({ value: '' }));

vi.mock('@duncit/table', async (importOriginal) => {
  const stub = await import('../../../__tests__/table-mock');
  type StubProps = Parameters<typeof stub.DuncitTable>[0];
  /** The portal-wide grid stub, asking for whatever `search.value` holds. */
  function SearchingTable(props: Readonly<StubProps>) {
    const fetchRows: StubProps['fetchRows'] = (query) => props.fetchRows({ ...(query as object), search: search.value });
    return <stub.DuncitTable {...props} fetchRows={fetchRows} />;
  }
  return { ...(await importOriginal<typeof import('@duncit/table')>()), DuncitTable: SearchingTable };
});

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.duncit.venuestudio';
const APP_STORE_URL = 'https://apps.apple.com/app/id6700000001';

const app = (fields: Record<string, unknown>) => ({ __typename: 'StudioApp', play_store_url: null, app_store_url: null, ...fields });

const VENUE = app({ app: 'VENUE', studio: 'venue', name: 'Venue Studio', play_store_url: PLAY_URL, app_store_url: APP_STORE_URL });
const HOST = app({ app: 'HOST', studio: 'host', name: 'Host Studio', play_store_url: PLAY_URL });
const GIG = app({ app: 'GIG', studio: 'gig', name: 'Gig Jobs' });

const answer = (studioApps: unknown[]): MockedResponse => ({
  request: { query: STUDIO_APPS },
  result: { data: { studioApps } },
});

afterEach(() => {
  search.value = '';
});

describe('StudioAppsPage', () => {
  it('lists each app with who it serves and a link for every store it is live on', async () => {
    renderWithProviders(<StudioAppsPage />, { mocks: [answer([VENUE, HOST, GIG])] });

    expect(screen.getByRole('status', { name: 'Loading studio apps…' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(3));

    expect(screen.getByRole('heading', { name: 'Studio apps' })).toBeInTheDocument();
    expect(screen.getByTestId('col-on_play')).toHaveTextContent('Google Play');
    expect(screen.getByTestId('col-on_app_store')).toHaveTextContent('App Store');

    // Unsorted, the rows keep the server's order. Live on both stores: each opens its own store page, named for the app and the store.
    const [venue, host, gig] = screen.getAllByTestId('table-row');
    expect(within(venue).getByTestId('value-studio')).toHaveTextContent('Venues');
    const play = within(venue).getByRole('link', { name: 'Open Venue Studio on Google Play' });
    expect(play).toHaveAttribute('href', PLAY_URL);
    expect(play).toHaveAttribute('target', '_blank');
    expect(play).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(venue).getByRole('link', { name: 'Open Venue Studio on App Store' })).toHaveAttribute('href', APP_STORE_URL);
    expect(within(venue).getByTestId('value-on_play')).toHaveTextContent('Live');

    // Live on Google Play only: the App Store says so instead of linking nowhere.
    expect(within(host).getByTestId('value-studio')).toHaveTextContent('Hosts');
    expect(within(host).getAllByTestId('studio-app-store-link')).toHaveLength(1);
    expect(within(host).getByTestId('studio-app-not-live')).toHaveTextContent('Not live yet');
    expect(within(host).getByTestId('value-on_app_store')).toHaveTextContent('Not live yet');

    // Live nowhere yet.
    expect(within(gig).getByTestId('value-studio')).toHaveTextContent('Gig jobs');
    expect(within(gig).queryByRole('link')).not.toBeInTheDocument();
    expect(within(gig).getAllByTestId('studio-app-not-live')).toHaveLength(2);
  });

  it('sends the admin to Tech › Mobile Applications for builds, in a new tab', async () => {
    renderWithProviders(<StudioAppsPage />, { mocks: [answer([VENUE])] });

    const manage = screen.getByRole('link', { name: 'Manage builds in Tech' });
    // A test run is a dev build, so the Tech console is the local one.
    expect(manage).toHaveAttribute('href', 'http://localhost:2009/mobile-apps');
    expect(manage).toHaveAttribute('target', '_blank');
    expect(manage).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Builds, releases and store listings live in Tech › Mobile Applications.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
  });

  it('shows a studio this build does not know by its id, and an app without store fields as not live', async () => {
    const nextStudio = { __typename: 'StudioApp', app: 'TOUR', studio: 'tour', name: 'Tour Studio' };
    renderWithProviders(<StudioAppsPage />, { mocks: [answer([nextStudio])] });

    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    const [row] = screen.getAllByTestId('table-row');
    expect(within(row).getByTestId('value-studio')).toHaveTextContent('tour');
    expect(within(row).getAllByTestId('studio-app-not-live')).toHaveLength(2);
  });

  it('finds an app by its name or the studio it serves', async () => {
    search.value = 'gig';
    renderWithProviders(<StudioAppsPage />, { mocks: [answer([VENUE, HOST, GIG])] });

    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    expect(screen.getByTestId('value-studio')).toHaveTextContent('Gig jobs');
    expect(screen.queryByRole('link', { name: /Venue Studio/ })).not.toBeInTheDocument();
  });

  it('says so when the server lists no apps', async () => {
    renderWithProviders(<StudioAppsPage />, { mocks: [answer([])] });

    await waitFor(() => expect(screen.getByTestId('table-empty')).toHaveTextContent('No studio apps yet.'));
  });

  it('shows the error instead of the table when the list cannot be read', async () => {
    renderWithProviders(<StudioAppsPage />, {
      mocks: [{ request: { query: STUDIO_APPS }, error: new Error('Studio apps are unavailable') }],
    });

    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Studio apps are unavailable');
    expect(screen.queryByTestId('duncit-table')).not.toBeInTheDocument();
  });
});
