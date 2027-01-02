import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * The console's own slice of the directory portal: its sidebar and its routes.
 *
 * The portal frame (chrome, login, logs) is @duncit/entity-consoles' subject;
 * what this console owns is the options it hands mountDirectoryPortal, so the
 * mount is captured rather than run.
 */
const captured = vi.hoisted(() => ({ options: null as unknown }));
const stubs = vi.hoisted(() => ({
  EventRequestsPage: () => null,
  StudioOptionFlagsPage: () => null,
  VenueEditorPage: () => null,
  VenuesPage: () => null,
  VenueRecordPage: () => null,
  VenuePlansPage: () => null,
  PlanRequestsPage: () => null,
  ExternalVenuesPage: () => null,
  ExternalVenuePage: () => null,
}));

vi.mock('@duncit/entity-consoles', () => ({
  mountDirectoryPortal: (options: unknown) => {
    captured.options = options;
  },
  VenueEditorPage: stubs.VenueEditorPage,
  VenuesPage: stubs.VenuesPage,
  ExternalVenuesPage: stubs.ExternalVenuesPage,
  ExternalVenuePage: stubs.ExternalVenuePage,
  VENUES_SPEC: { key: 'venues-spec' },
}));
vi.mock('@duncit/logs', () => ({ logs: { portal: { venues: 'venues-logs' } } }));
vi.mock('@duncit/shell', () => ({
  EventRequestsPage: stubs.EventRequestsPage,
  StudioOptionFlagsPage: stubs.StudioOptionFlagsPage,
}));
vi.mock('../../src/config/app-config', () => ({ appConfig: { key: 'venues' } }));
vi.mock('../../src/VenueRecordPage', () => ({ default: stubs.VenueRecordPage }));
vi.mock('../../src/pages/venue-plans', () => ({ default: stubs.VenuePlansPage }));
vi.mock('../../src/pages/plan-requests', () => ({ default: stubs.PlanRequestsPage }));
vi.mock('@duncit/app-settings', () => ({
  VENUE_KIT_BUNDLE: { venueKit: { name: 'Duncit Venue Kit' } },
  VENUE_PLANS_BUNDLE: { venuePlans: { perYear: 'per year' } },
  VENUE_PLAN_REQUESTS_BUNDLE: { venuePlanRequests: { console: { pageTitle: 'Plan requests' } } },
}));

interface NavEntry {
  label: string;
  labelKey: string;
  to: string;
  icon: string;
}
interface MountOptions {
  i18nFallback: unknown;
  console: {
    listPath: string;
    nav: NavEntry[];
    routes: (authed: (element: ReactNode) => ReactNode) => ReactElement<{ children: ReactNode }>;
  };
}

/** The console's routes as [path, element], with `authed` marking what it guarded. */
const routesOf = (options: MountOptions) => {
  const authed = (element: ReactNode) => ({ guarded: element });
  const fragment = options.console.routes(authed);
  return (fragment.props.children as ReactElement<{ path: string; element: { guarded: ReactElement } }>[])
    .filter(isValidElement)
    .map((route) => [route.props.path, route.props.element] as const);
};

let options: MountOptions;

beforeAll(async () => {
  await import('../../src/main');
  options = captured.options as MountOptions;
});

describe('Venues console mount', () => {
  it('lists Venues, External venues, Event Requests, Plans, Plan requests, then Studio Options, each with a localization key', () => {
    expect(options.console.nav).toEqual([
      { label: 'Venues', labelKey: 'shell.nav.venues', to: '/venues', icon: 'storefront' },
      { label: 'External venues', labelKey: 'shell.nav.externalVenues', to: '/external-venues', icon: 'location' },
      { label: 'Event Requests', labelKey: 'shell.nav.eventRequests', to: '/event-requests', icon: 'calendar' },
      { label: 'Plans', labelKey: 'shell.nav.venuePlans', to: '/plans', icon: 'inventory' },
      { label: 'Plan requests', labelKey: 'shell.nav.venuePlanRequests', to: '/plan-requests', icon: 'sales' },
      { label: 'Studio Options', labelKey: 'shell.nav.studioOptions', to: '/studio-options', icon: 'tune' },
    ]);
  });

  it('gives every sidebar entry a route', () => {
    const paths = routesOf(options).map(([path]) => path);
    for (const entry of options.console.nav) expect(paths).toContain(entry.to);
  });

  it('opens Event Requests as the shared page, scoped to venues across the console', () => {
    const route = routesOf(options).find(([path]) => path === '/event-requests');
    const page = route?.[1].guarded;

    expect(page?.type).toBe(stubs.EventRequestsPage);
    // "console" is every venue's requests; "owner" is the partner's own only.
    expect(page?.props).toEqual({ targetType: 'VENUE', scope: 'console' });
  });

  it.each(['/plans', '/venue-kit'])('opens Plans at %s, the old Venue Kit address included', (address) => {
    const route = routesOf(options).find(([path]) => path === address);
    expect(route?.[1].guarded.type).toBe(stubs.VenuePlansPage);
  });

  it('opens Plan requests at /plan-requests', () => {
    const route = routesOf(options).find(([path]) => path === '/plan-requests');
    expect(route?.[1].guarded.type).toBe(stubs.PlanRequestsPage);
  });

  it('opens the external venues list and one venue from it', () => {
    const page = (address: string) => routesOf(options).find(([path]) => path === address)?.[1].guarded.type;

    expect(page('/external-venues')).toBe(stubs.ExternalVenuesPage);
    expect(page('/external-venues/:id')).toBe(stubs.ExternalVenuePage);
  });

  it('ships the plans, Venue Kit and plan request copy as local fallback', () => {
    expect(options.i18nFallback).toEqual({
      venueKit: { name: 'Duncit Venue Kit' },
      venuePlans: { perYear: 'per year' },
      venuePlanRequests: { console: { pageTitle: 'Plan requests' } },
    });
  });

  it('opens Studio Options as the shared flags page for the Venue Studio only', () => {
    const route = routesOf(options).find(([path]) => path === '/studio-options');
    const page = route?.[1].guarded;

    expect(page?.type).toBe(stubs.StudioOptionFlagsPage);
    expect(page?.props).toEqual({ studio: 'VENUE' });
  });

  it('keeps every route behind the sign-in gate', () => {
    const routes = routesOf(options);
    expect(routes.map(([path]) => path)).toEqual([
      '/venues/new',
      '/venues',
      '/external-venues',
      '/external-venues/:id',
      '/plans',
      '/plan-requests',
      '/venue-kit',
      '/studio-options',
      '/event-requests',
      '/venues/:venueId',
      '/venues/:venueId/edit',
    ]);
    for (const [, element] of routes) expect(element).toHaveProperty('guarded');
  });
});
