import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Routes, StaticRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

// Each page is a stand-in that names itself, so the route table can be read off the markup.
vi.mock('../../src/pages/partners/PartnersPage', () => ({ default: () => <main data-page="PartnersPage" /> }));
vi.mock('../../src/pages/settings/EngagementSettingsPage', () => ({ default: () => <main data-page="EngagementSettingsPage" /> }));

import { engagementRoutes } from '../../src/routes';

/** Stands in for the shell's guard, which also wraps each page in its error boundary. */
const authed = (element: ReactElement) => <div data-authed="yes">{element}</div>;

const pageAt = (path: string) =>
  renderToStaticMarkup(
    <StaticRouter location={path}>
      <Routes>{engagementRoutes(authed as never)}</Routes>
    </StaticRouter>
  );

describe('engagementRoutes', () => {
  it.each([
    ['/partners', 'PartnersPage'],
    ['/settings', 'EngagementSettingsPage'],
  ])('puts %s behind sign-in on %s', (path, page) => {
    expect(pageAt(path)).toBe(`<div data-authed="yes"><main data-page="${page}"></main></div>`);
  });

  it('leaves every other path to the shell', () => {
    expect(pageAt('/nowhere')).toBe('');
  });
});
