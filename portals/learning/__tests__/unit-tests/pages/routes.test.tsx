import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { LegacyPortalRoute, learningRoutes, PlaylistLinkRoute, PlaylistRoute, PortalRoute, UserReportRoute, WatchRoute } from '../../../src/routes';
import { renderScreen } from '../helpers/render';

vi.mock('../../../src/pages/dashboard/LearningDashboardPage', () => ({ default: () => <p>Dashboard page</p> }));
vi.mock('../../../src/pages/portal/PortalLearningPage', () => ({ default: ({ portal }: { portal: string }) => <p>{`Portal page ${portal}`}</p> }));
vi.mock('../../../src/pages/portal/PlaylistPage', () => ({ default: ({ portal, slug }: { portal: string; slug: string }) => <p>{`Playlist page ${portal}/${slug}`}</p> }));
vi.mock('../../../src/pages/link/PlaylistLinkPage', () => ({ default: ({ id }: { id: string }) => <p>{`Playlist link ${id}`}</p> }));
vi.mock('../../../src/pages/watch/WatchPage', () => ({ default: ({ id }: { id: string }) => <p>{`Watch page ${id}`}</p> }));
vi.mock('../../../src/pages/team/TeamPage', () => ({ default: () => <p>Team page</p> }));
vi.mock('../../../src/pages/team/UserReportPage', () => ({ default: ({ userId }: { userId: string }) => <p>{`Report page ${userId}`}</p> }));
vi.mock('../../../src/pages/uploads/VideoUploadsPage', () => ({ default: () => <p>Uploads page</p> }));

const ROUTES = (
  <Routes>
    {learningRoutes((element) => (
      <section aria-label="Signed-in page">{element}</section>
    ))}
    <Route path="*" element={<p>Nowhere</p>} />
  </Routes>
);

const open = (route: string) => renderScreen(ROUTES, {}, route);

describe('learningRoutes', () => {
  it.each([
    ['/', 'Dashboard page'],
    ['/p/crm', 'Portal page crm'],
    ['/p/crm/list/calling-basics', 'Playlist page crm/calling-basics'],
    ['/watch/abc', 'Watch page abc'],
    ['/l/abc', 'Playlist link abc'],
    ['/team', 'Team page'],
    ['/team/u1', 'Report page u1'],
  ])('opens %s inside the signed-in wrapper', (route, text) => {
    open(route);

    expect(within(screen.getByRole('region', { name: 'Signed-in page' })).getByText(text)).toBeTruthy();
  });

  it('opens the managers video uploads once their code has loaded', async () => {
    open('/settings/uploads');

    expect(await screen.findByText('Uploads page')).toBeTruthy();
  });

  it('keeps the first version bookmarks working: /learn/:portal goes to /p/:portal', () => {
    open('/learn/crm');

    expect(screen.getByText('Portal page crm')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/p/crm');
  });

  it('sends /learn with no console to the dashboard', () => {
    open('/learn');

    expect(screen.getByText('Dashboard page')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/');
  });
});

describe('route components without their address part', () => {
  it.each([
    ['portal', <PortalRoute key="p" />, '/'],
    ['playlist', <PlaylistRoute key="l" />, '/'],
    ['watch', <WatchRoute key="w" />, '/'],
    ['playlist link', <PlaylistLinkRoute key="s" />, '/'],
    ['report', <UserReportRoute key="r" />, '/team'],
    ['legacy', <LegacyPortalRoute key="g" />, '/'],
  ])('sends the %s route back where it belongs', (_name, element, target) => {
    renderScreen(element, {}, '/somewhere');

    expect(screen.getByTestId('location').textContent).toBe(target);
  });
});
