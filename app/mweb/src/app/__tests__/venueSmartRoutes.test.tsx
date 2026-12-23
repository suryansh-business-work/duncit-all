import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, useParams } from 'react-router';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import { VENUE_SMART_ROUTES, venueSmartRoutes } from '../AppRoutes/venueSmartRoutes';

// The sign-in guard stands in as a labelled region, so the test sees that every page sits behind it.
vi.mock('../AuthGuards', () => ({
  RequireAuth: ({ children }: { children: JSX.Element }) => <section aria-label="signed in">{children}</section>,
  RedirectIfAuthed: ({ children }: { children: JSX.Element }) => children,
}));

// The page stands in as the tool it was handed (plus the :id it reads), so the
// test checks which tool a path opens, not the pages themselves.
vi.mock('../AppRoutes/lazyPages', () => ({
  VenueSmartPage: function Page({ tool }: { tool: string }) {
    const { id } = useParams();
    return <p>{id ? `${tool} ${id}` : tool}</p>;
  },
}));

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{venueSmartRoutes()}</Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
});

describe('venueSmartRoutes', () => {
  it.each([
    ['/venues/plans', 'plans'],
    ['/venues/smart/pos', 'pos'],
    ['/venues/smart/kitchen', 'kitchen'],
    ['/venues/smart/pos-settings', 'pos-settings'],
    ['/venues/smart/tables', 'tables'],
    ['/venues/smart/tables/t-7', 'table t-7'],
    ['/venues/smart/devices', 'devices'],
    ['/venues/smart/cameras', 'cameras'],
    ['/venues/smart/cameras/c-2', 'camera c-2'],
    ['/venues/smart/insights', 'insights'],
    ['/venues/smart/reputation', 'reputation'],
  ])('opens %s signed in', (path, page) => {
    open(path);
    expect(screen.getByRole('region', { name: 'signed in' })).toHaveTextContent(page);
  });

  it('has one route per page, and a page for every Venue Smart option the Studio catalogue lists', () => {
    expect(VENUE_SMART_ROUTES).toHaveLength(11);
    // Live Desk is console-only for now: the app opens it in the Partner app, so it has no mWeb route yet.
    const smart = STUDIO_OPTION_LIST.VENUE.filter((option) => option.group === 'smart' && !option.consoleOnly);
    expect(smart).toHaveLength(8);
    for (const option of smart) {
      cleanup();
      open(option.path ?? '');
      expect(screen.getByRole('region', { name: 'signed in' }).textContent, option.key).not.toBe('');
    }
  });

  it('opens nothing for a path it does not own', () => {
    open('/venues/smart/unknown');
    expect(screen.queryByRole('region', { name: 'signed in' })).toBeNull();
  });
});
