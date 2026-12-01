import { describe, expect, it, vi } from 'vitest';
import { renderHook, screen } from '@testing-library/react';
import { ApolloProvider } from '@apollo/client/react';
import type { ReactElement } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { accessAnswer, fakeServer } from '../mocks/simulator.mock';

// The pages are tested on their own; here only which address opens which, and who may.
const page = vi.hoisted(() => (name: string) => ({ default: () => `page:${name}` }));
vi.mock('../../src/pages/app-web-simulator/overview', () => page('overview'));
vi.mock('../../src/pages/app-web-simulator/launch', () => page('launch'));
vi.mock('../../src/pages/app-web-simulator/launch/workspace', () => page('workspace'));
vi.mock('../../src/pages/app-web-simulator/devices', () => page('devices'));
vi.mock('../../src/pages/app-web-simulator/vault', () => page('vault'));
vi.mock('../../src/pages/app-web-simulator/access', () => page('access'));
vi.mock('../../src/pages/app-web-simulator/scenarios', () => page('scenarios'));
vi.mock('../../src/pages/app-web-simulator/scenarios/editor', () => page('scenario'));
vi.mock('../../src/pages/app-web-simulator/recordings', () => page('recordings'));
vi.mock('../../src/pages/app-web-simulator/editor', () => page('videos'));
vi.mock('../../src/pages/app-web-simulator/editor/studio', () => page('studio'));
vi.mock('../../src/pages/app-web-simulator/generation', () => page('generation'));
vi.mock('../../src/pages/app-web-simulator/generation/video', () => page('generate'));
vi.mock('../../src/pages/app-web-simulator/renders', () => page('renders'));
vi.mock('../../src/pages/app-web-simulator/publishing', () => page('publishing'));
vi.mock('../../src/pages/app-web-simulator/logs', () => page('logs'));
vi.mock('../../src/pages/app-web-simulator/settings', () => page('settings'));

import { appConfig } from '../../src/config/app-config';
import { SIMULATOR_NAV } from '../../src/config/simulator-nav';
import { isTechSeat } from '../../src/lib/roles';
import { simulatorRoutes } from '../../src/pages/app-web-simulator/routes';
import { SIMULATOR_PATHS } from '../../src/pages/app-web-simulator/shared/paths';

const ROOT = '/app-web-simulator';

const open = (path: string, permissions: string[]) => {
  const server = fakeServer({ TechMySimulatorAccess: accessAnswer(permissions) });
  const authed = (element: ReactElement) => (
    <ApolloProvider client={server.client}>
      <div data-testid="authed">{element}</div>
    </ApolloProvider>
  );
  renderWithProviders(<div />, { initialEntries: [path], routes: <>{simulatorRoutes(authed)}</> });
};

describe('simulator routes', () => {
  it.each([
    ['/overview', 'simulator.view', 'overview'],
    ['/launch', 'simulator.launch', 'launch'],
    ['/launch/s1', 'simulator.view', 'workspace'],
    ['/devices', 'simulator.view', 'devices'],
    ['/vault', 'simulator.credentials.view_metadata', 'vault'],
    ['/access', 'simulator.credentials.manage_access', 'access'],
    ['/scenarios', 'simulator.view', 'scenarios'],
    ['/scenarios/new', 'simulator.automation.execute', 'scenario'],
    ['/recordings', 'simulator.recordings.view', 'recordings'],
    ['/editor', 'simulator.video.edit', 'videos'],
    ['/editor/v1', 'simulator.video.edit', 'studio'],
    ['/generation', 'simulator.video.edit', 'generation'],
    ['/generation/v1', 'simulator.video.edit', 'generate'],
    ['/renders', 'simulator.video.edit', 'renders'],
    ['/publishing', 'simulator.video.edit', 'publishing'],
    ['/logs', 'simulator.logs.view', 'logs'],
    ['/settings', 'simulator.settings.manage', 'settings'],
  ])('opens %s with %s alone, inside the session gate', async (path, permission, name) => {
    open(`${ROOT}${path}`, [permission]);
    expect(await screen.findByText(`page:${name}`)).toBeInTheDocument();
    expect(screen.getByTestId('authed')).toHaveTextContent(`page:${name}`);
  });

  it.each(['/overview', '/launch', '/vault', '/settings', '/editor/v1'])('refuses %s to somebody without its permission', async (path) => {
    open(`${ROOT}${path}`, []);
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument();
    expect(screen.queryByText(/^page:/)).not.toBeInTheDocument();
  });

  it('opens the overview at the module’s own address', async () => {
    open(ROOT, ['simulator.view']);
    expect(await screen.findByText('page:overview')).toBeInTheDocument();
  });
});

describe('the simulator in the sidebar', () => {
  it('links every list page once, in the order a session is made', () => {
    expect(SIMULATOR_NAV.children.map((child) => child.to)).toEqual(Object.values(SIMULATOR_PATHS));
  });

  it('is named by shipped translations that say the same as the English beside them', () => {
    const { t } = renderHook(() => useTranslation()).result.current;
    for (const item of [SIMULATOR_NAV, ...SIMULATOR_NAV.children]) expect(t(item.labelKey)).toBe(item.label);
  });

  it('is part of the console’s own sidebar', () => {
    expect(appConfig.nav).toContain(SIMULATOR_NAV);
  });
});

describe('isTechSeat', () => {
  it.each([
    [['SUPER_ADMIN'], true],
    [['USER', 'TECH_MANAGER'], true],
    [['SIMULATOR_USER'], false],
    [['MARKETING_MANAGER'], false],
    [[], false],
    [null, false],
    [undefined, false],
  ])('reads %j as %s', (roles, expected) => {
    expect(isTechSeat(roles)).toBe(expected);
  });
});
