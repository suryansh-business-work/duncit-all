import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, useLocation } from 'react-router';
import { fireEvent, screen, within } from '@testing-library/react';
import { AppDetailPage, AppsPage } from '../../src/pages/website';
import { APP_PAGES } from '../../src/pages/website/apps/queries';
import { renderWithProviders } from '../testkit';
import { en } from '../en';
import { answerQuery, resetApollo } from '../hooks-mock';
import { answerStudioApps, makeAppPage } from '../mocks/apps.mock';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
}));
// The three tabs have their own suites; here they only say which one is showing.
vi.mock('../../src/pages/website/apps/details/AppDetailsTab', () => ({ default: ({ appId }: { appId: string }) => <p>details of {appId}</p> }));
vi.mock('../../src/pages/website/apps/videos/LearningVideosTab', () => ({ default: ({ appId }: { appId: string }) => <p>videos of {appId}</p> }));
vi.mock('../../src/pages/website/apps/captions/CaptionsTab', () => ({ default: ({ appId }: { appId: string }) => <p>captions of {appId}</p> }));

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

const pages = [
  makeAppPage({ app_id: 'duncit', tagline: 'Find your people', is_published: true, updated_at: '2026-12-01T10:00:00.000Z' }),
  makeAppPage({ app_id: 'venue', tagline: 'Run your venue' }),
];

const mount = (entry = '/apps') =>
  renderWithProviders(<></>, {
    initialEntries: [entry],
    routes: (
      <>
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/apps/:appId" element={<><AppDetailPage /><Where /></>} />
      </>
    ),
  });

beforeEach(() => {
  resetApollo();
  answerStudioApps();
});

describe('AppsPage', () => {
  it('lists every app by name with its tagline and whether its page is out', async () => {
    answerQuery(APP_PAGES, { data: { appPages: pages } });
    mount();
    expect(screen.getByText(en('websiteApp.apps.title'))).toBeInTheDocument();
    expect(await screen.findByText('Duncit')).toBeInTheDocument();
    expect(screen.getByText('Find your people')).toBeInTheDocument();
    expect(screen.getByText('Duncit Venue')).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.published'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.notPublished'))).toBeInTheDocument();
  });

  it('opens an app from its edit button', async () => {
    answerQuery(APP_PAGES, { data: { appPages: pages } });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: en('websiteApp.apps.editApp', { app: 'Duncit Venue' }) }));
    expect(await screen.findByText('details of venue')).toBeInTheDocument();
  });

  it('opens an app from its row', async () => {
    answerQuery(APP_PAGES, { data: { appPages: pages } });
    mount();
    fireEvent.click(await screen.findByText('Find your people'));
    expect(await screen.findByText('details of duncit')).toBeInTheDocument();
  });

  it('shows a placeholder while loading and says so when the pages cannot be read', () => {
    answerQuery(APP_PAGES, { loading: true });
    const { unmount } = mount();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    unmount();
    answerQuery(APP_PAGES, { error: new Error('down') });
    mount();
    expect(screen.getByText(en('websiteApp.apps.loadFailed'))).toBeInTheDocument();
  });
});

describe('AppDetailPage', () => {
  it('names the app, opens on Details and moves between the tabs through the address', async () => {
    mount('/apps/venue');
    expect(screen.getByRole('heading', { name: 'Duncit Venue' })).toBeInTheDocument();
    expect(screen.getByText('details of venue')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: en('websiteApp.apps.tabVideos') }));
    expect(await screen.findByText('videos of venue')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/apps/venue?selectedtab=videos');
    fireEvent.click(screen.getByRole('tab', { name: en('websiteApp.apps.tabCaptions') }));
    expect(await screen.findByText('captions of venue')).toBeInTheDocument();
  });

  it('goes back to the list', async () => {
    answerQuery(APP_PAGES, { data: { appPages: pages } });
    mount('/apps/duncit?selectedtab=captions');
    expect(screen.getByText('captions of duncit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: en('websiteApp.apps.back') }));
    expect(await screen.findByText(en('websiteApp.apps.title'))).toBeInTheDocument();
  });

  it('works without an app in the address (falls back to no app)', () => {
    renderWithProviders(<AppDetailPage />);
    const tabs = screen.getByRole('tablist');
    expect(within(tabs).getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByText('details of')).toBeInTheDocument();
  });
});
