import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes } from 'react-router';

const { page } = vi.hoisted(() => ({ page: (name: string) => ({ default: () => name }) }));
vi.mock('../../src/pages/approvals/ApprovalsPage', () => page('approvals'));
vi.mock('../../src/pages/builder/BuilderPage', () => page('builder'));
vi.mock('../../src/pages/decisions/DecisionsPage', () => page('decisions'));
vi.mock('../../src/pages/run/RunPage', () => page('run'));
vi.mock('../../src/pages/runs/RunsPage', () => page('runs'));
vi.mock('../../src/pages/scheduler/SchedulerPage', () => page('scheduler'));
vi.mock('../../src/pages/settings/SettingsPage', () => page('settings'));
vi.mock('../../src/pages/workflows/WorkflowsPage', () => page('workflows'));

import { appConfig } from '../../src/config/app-config';
import { workflowRoutes } from '../../src/routes';

const at = (path: string) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      {/* Every screen goes through the console's own login gate and chrome. */}
      <Routes>{workflowRoutes((element) => <section aria-label="gate">{element}</section>)}</Routes>
    </MemoryRouter>
  );
  return screen.queryByRole('region', { name: 'gate' })?.textContent ?? null;
};

describe('the console’s screens', () => {
  it.each([
    ['/workflows', 'workflows'],
    ['/workflows/w1', 'builder'],
    ['/runs', 'runs'],
    ['/runs/r1', 'run'],
    ['/scheduler', 'scheduler'],
    ['/approvals', 'approvals'],
    ['/decisions', 'decisions'],
    ['/settings', 'settings'],
  ])('%s opens %s behind the gate', (path, name) => {
    expect(at(path)).toBe(name);
  });

  it('every entry of the sidebar but the dashboard leads to one of them', () => {
    const missing = appConfig.nav.filter((item) => item.to !== '/').filter((item) => {
      const found = at(item.to);
      document.body.replaceChildren();
      return found === null;
    });
    expect(missing).toEqual([]);
  });
});
