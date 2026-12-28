import { describe, expect, it } from 'vitest';
import type { AppNavItem } from '@duncit/shell';
import { appConfig, buildNav, landingPath } from './app-config';
import { PARTNER_SECTIONS, type PartnerRole } from './partner-sections';

/** Every route in a nav tree, depth-first — the entries a partner can reach. */
const routes = (items: readonly AppNavItem[]): string[] =>
  items.flatMap((item) => [...(item.to ? [item.to] : []), ...routes(item.children ?? [])]);
const keysOf = (items: readonly AppNavItem[]) => items.map((item) => item.labelKey);
const tailKeys = keysOf(appConfig.nav);

/** The All options page each studio's sidebar opens with. */
const OPTIONS: Record<PartnerRole, string> = {
  VENUE_OWNER: '/venues/options',
  HOST: '/host/options',
  CLUB_ADMIN: '/club-admin/options',
  ECOMM_MANAGER: '/ecomm/options',
};

const optionsRoutes = (items: readonly AppNavItem[]) => routes(items).filter((to) => to.endsWith('/options'));
const group = (nav: readonly AppNavItem[], labelKey: string) => nav.find((item) => item.labelKey === labelKey);
const childRoutes = (nav: readonly AppNavItem[], labelKey: string) => (group(nav, labelKey)?.children ?? []).map((child) => child.to);
/** A studio's own part of the sidebar: everything above the Help / Gig Jobs / Earn tail. */
const studioPart = (nav: readonly AppNavItem[]) => nav.slice(0, nav.length - tailKeys.length);

describe('buildNav — every studio is grouped the same way', () => {
  it('opens the Venue Studio with All options, then Insights, Venues, Pods, Requests, Food and Finance', () => {
    const nav = buildNav(['VENUE_OWNER']);
    expect(keysOf(studioPart(nav))).toEqual([
      'studioMenu.allOptions',
      'studioMenu.group.insights',
      'studioMenu.group.venues',
      'studioMenu.group.pods',
      'studioMenu.group.requests',
      'studioMenu.group.food',
      'studioMenu.group.finance',
    ]);
    expect(nav[0]).toMatchObject({ to: '/venues/options', icon: 'widgets' });
    expect(childRoutes(nav, 'studioMenu.group.insights')).toEqual(['/venues/dashboard']);
  });

  it('lists each Venue group’s options in the agreed order', () => {
    const nav = buildNav(['VENUE_OWNER'], { autoPods: true });
    expect(childRoutes(nav, 'studioMenu.group.venues')).toEqual([
      '/register-venue', '/venues/plans', '/venues/features', '/venues/type-capacity', '/venues/opening-hours', '/venues/amenities', '/venues/leaves', '/venues/fees',
      '/venues/price-rules', '/venues/settings', '/venues/publish', '/venues/banner-kit', '/verification',
    ]);
    expect(childRoutes(nav, 'studioMenu.group.pods')).toEqual([
      '/venues/pods', '/venues/calendar', '/venues/chats', '/venues/rented-items', '/venues/banners',
    ]);
    expect(childRoutes(nav, 'studioMenu.group.requests')).toEqual([
      '/venues/requests', '/venues/pod-requests', '/venues/change-requests', '/venues/auto-pods', '/venues/nearby-hosts',
    ]);
    expect(childRoutes(nav, 'studioMenu.group.food')).toEqual([
      '/venues/food-dashboard', '/venues/food-menu', '/venues/food-orders', '/venues/food-coupons', '/venues/food-settings',
    ]);
    expect(childRoutes(nav, 'studioMenu.group.finance')).toEqual(['/venues/earnings', '/wallet']);
  });

  it('groups the Host Studio: Insights, Pods, Requests, Profile, Finance — no single "Host Options" row', () => {
    const nav = buildNav(['HOST'], { autoPods: true });
    expect(keysOf(studioPart(nav))).toEqual([
      'studioMenu.allOptions',
      'studioMenu.group.insights',
      'studioMenu.group.pods',
      'studioMenu.group.requests',
      'studioMenu.group.profile',
      'studioMenu.group.finance',
    ]);
    expect(childRoutes(nav, 'studioMenu.group.pods')).toEqual([
      '/host/pods?new=1', '/host/pods', '/host/requested-pods', '/host/draft-pods', '/host/auto-pods',
    ]);
    expect(childRoutes(nav, 'studioMenu.group.requests')).toEqual([
      '/host/pod-requests', '/host/event-requests', '/host/change-requests', '/host/nearby-venues',
    ]);
    expect(nav.some((item) => item.featured && item.to === '/host/options')).toBe(false);
  });

  it('groups the Brand and Club Admin Studios', () => {
    const brand = buildNav(['ECOMM_MANAGER'], { products: true });
    expect(keysOf(studioPart(brand)).slice(1)).toEqual([
      'studioMenu.group.insights', 'studioMenu.group.brands', 'studioMenu.group.orders', 'studioMenu.group.finance',
    ]);
    expect(childRoutes(brand, 'studioMenu.group.brands')).toEqual([
      '/ecomm-brand', '/ecomm-brand/integrations', '/ecomm-brand/warehouses', '/verification',
    ]);
    expect(childRoutes(brand, 'studioMenu.group.orders')).toEqual([
      '/ecomm-brand/orders', '/ecomm-brand/returns', '/ecomm-brand/deletion-refunds',
    ]);
    expect(childRoutes(brand, 'studioMenu.group.insights')).toEqual(['/ecomm/dashboard']);
    const club = buildNav(['CLUB_ADMIN'], { autoPods: true });
    expect(childRoutes(club, 'studioMenu.group.insights')).toEqual(['/club-admin/dashboard']);
    expect(childRoutes(club, 'studioMenu.group.clubs')).toEqual(['/club-admin/clubs', '/club-admin/monitoring', '/verification']);
    expect(childRoutes(club, 'studioMenu.group.requests')).toEqual(['/club-admin/auto-pods', '/club-admin/change-requests']);
  });

  it('gives every option row its hint and an icon, and every group an icon but no link', () => {
    for (const role of ['VENUE_OWNER', 'HOST', 'CLUB_ADMIN', 'ECOMM_MANAGER'] as const) {
      for (const item of studioPart(buildNav([role], { products: true, autoPods: true })).slice(1)) {
        expect(item.icon).toEqual(expect.any(String));
        if (item.children) {
          expect(item.to).toBeUndefined();
          for (const child of item.children) {
            expect(child.captionKey).toMatch(/Hint$/);
            expect(child.icon).toEqual(expect.any(String));
          }
        }
      }
    }
  });

  it('lists Auto Pods only while its flag is on', () => {
    expect(routes(buildNav(['VENUE_OWNER']))).not.toContain('/venues/auto-pods');
    expect(routes(buildNav(['HOST'], { autoPods: false }))).not.toContain('/host/auto-pods');
    expect(routes(buildNav(['CLUB_ADMIN'], { autoPods: true }))).toContain('/club-admin/auto-pods');
  });

  it('leaves out an option whose Studio flag a staff console switched off, and keeps the rest', () => {
    const off = (key: string) => [{ key, enabled: false }];
    expect(routes(buildNav(['VENUE_OWNER'], { flags: off('studio_venue_food_menu') }))).not.toContain('/venues/food-menu');
    expect(routes(buildNav(['VENUE_OWNER'], { flags: off('studio_venue_food_menu') }))).toContain('/venues/food-orders');
    // The Partner console never reads the app-only flags.
    expect(routes(buildNav(['VENUE_OWNER'], { flags: off('app_studio_venue_calendar') }))).toContain('/venues/calendar');
    // A group whose every option is hidden leaves the sidebar too.
    const clubs = ['studio_club_clubs', 'studio_club_monitoring', 'studio_club_verification'].map((key) => ({ key, enabled: false }));
    expect(keysOf(buildNav(['CLUB_ADMIN'], { flags: clubs }))).not.toContain('studioMenu.group.clubs');
    expect(routes(buildNav(['CLUB_ADMIN'], { flags: [{ key: 'studio_club_clubs', enabled: true }] }))).toContain('/club-admin/clubs');
  });

  it('links exactly one All options page per nav, whichever studio is open', () => {
    for (const role of ['VENUE_OWNER', 'HOST', 'CLUB_ADMIN', 'ECOMM_MANAGER'] as const) {
      expect(optionsRoutes(buildNav([role], { products: true, autoPods: true }))).toEqual([OPTIONS[role]]);
    }
  });

  it('shows the active studio only, and falls back to the first one held', () => {
    const roles = ['HOST', 'VENUE_OWNER'];
    expect(buildNav(roles, { activeRole: 'HOST' })[0].to).toBe('/host/options');
    expect(optionsRoutes(buildNav(roles, { activeRole: 'VENUE_OWNER' }))).toEqual(['/venues/options']);
    expect(optionsRoutes(buildNav(roles, { activeRole: 'CLUB_ADMIN' }))).toEqual(['/venues/options']);
    const host = routes(buildNav(roles, { activeRole: 'HOST' }));
    expect(host).not.toContain('/venues/options');
    expect(host).not.toContain('/venues/food-orders');
  });
});

describe('buildNav — the MCP, Help, Gig Jobs and Earn tail', () => {
  it('ends every studio, and the no-studio nav, with the same tail', () => {
    for (const nav of [buildNav([]), buildNav(['HOST']), buildNav(['VENUE_OWNER']), buildNav(['ECOMM_MANAGER'], { products: true })]) {
      expect(keysOf(nav.slice(-tailKeys.length))).toEqual(tailKeys);
    }
    expect(tailKeys).toEqual(['studioMenu.shared.mcp', 'studioMenu.group.help', 'studioMenu.group.gigs', 'studioMenu.shared.earn']);
  });

  it('puts MCP right before Help, as one link to the MCP page with its hint', () => {
    const nav = buildNav(['VENUE_OWNER']);
    const mcp = nav.findIndex((item) => item.labelKey === 'studioMenu.shared.mcp');
    expect(nav[mcp]).toMatchObject({ to: '/mcp', icon: 'hub', captionKey: 'studioMenu.shared.mcpHint' });
    expect(nav[mcp].children).toBeUndefined();
    expect(nav[mcp + 1].labelKey).toBe('studioMenu.group.help');
  });

  it('holds FAQs, Support and Policies under Help, and the three gig pages under Gig Jobs', () => {
    const nav = buildNav([]);
    expect(childRoutes(nav, 'studioMenu.group.help')).toEqual(['/faqs', '/support', '/policies']);
    expect(childRoutes(nav, 'studioMenu.group.gigs')).toEqual(['/gigs', '/gigs/new', '/gigs/mine']);
  });

  it('keeps Earn with Duncit the highlighted card pinned to the foot', () => {
    expect(appConfig.nav.at(-1)).toMatchObject({ to: '/earn', featured: true, pinBottom: true, captionKey: 'studioMenu.shared.earnHint' });
  });

  it('invites a user with no partner role in, and offers nothing they cannot use', () => {
    const nav = buildNav([]);
    expect(nav[0].to).toBe('/be-a-host');
    expect(routes(nav)).not.toContain('/wallet');
    expect(optionsRoutes(nav)).toEqual([]);
    expect(buildNav([], { products: true })[1].to).toBe('/become-a-brand-partner');
  });

  it('never puts the host application form in the sidebar', () => {
    expect(routes(buildNav([]))).not.toContain('/become-host');
    expect(routes(buildNav(['HOST']))).not.toContain('/become-host');
    expect(routes(buildNav(['HOST']))).not.toContain('/be-a-host');
  });

  it('handles null / undefined roles as no partner roles', () => {
    expect(routes(buildNav(null))).not.toContain('/wallet');
    expect(routes(buildNav(undefined))).not.toContain('/wallet');
  });

  it('keeps Withdrawal for an e-commerce partner while the shop is switched off', () => {
    const off = buildNav(['ECOMM_MANAGER']);
    expect(routes(off)).not.toContain('/ecomm/options');
    expect(routes(off)).toContain('/wallet');
  });
});

describe('landingPath', () => {
  it('lands each studio on its All options page', () => {
    for (const section of PARTNER_SECTIONS) {
      expect(landingPath([section.role], true)).toBe(OPTIONS[section.role]);
    }
  });

  it('lands somebody holding several studios on the one they are in, else the first in sidebar order', () => {
    const roles = ['HOST', 'CLUB_ADMIN', 'ECOMM_MANAGER'];
    expect(landingPath(roles, true, 'ECOMM_MANAGER')).toBe('/ecomm/options');
    expect(landingPath(roles, true, 'HOST')).toBe('/host/options');
    expect(landingPath(roles)).toBe('/club-admin/options');
    expect(landingPath(roles, true, null)).toBe('/club-admin/options');
    expect(landingPath(roles, true, 'VENUE_OWNER')).toBe('/club-admin/options');
    expect(landingPath(roles, false, 'ECOMM_MANAGER')).toBe('/club-admin/options');
  });

  it('lands an e-commerce-only partner on Earn while products are off', () => {
    expect(landingPath(['ECOMM_MANAGER'], false)).toBe('/earn');
    expect(landingPath(['ECOMM_MANAGER'], true)).toBe('/ecomm/options');
  });

  it('lands somebody with no partner role on Earn', () => {
    expect(landingPath([])).toBe('/earn');
    expect(landingPath(null)).toBe('/earn');
  });
});

describe('waiting-work badges', () => {
  const waiting = { count: 4, labelKey: 'shell.nav.waitingForYourAction' };
  const requestsRow = (nav: readonly AppNavItem[]) =>
    group(nav, 'studioMenu.group.requests')?.children?.find((child) => child.to === '/venues/requests');

  it('puts the count on Workshop & Event Requests, by its option key', () => {
    expect(requestsRow(buildNav(['VENUE_OWNER'], { badges: { 'slot-requests': waiting } }))?.badge).toEqual(waiting);
  });

  it('puts the Auto Pods count on Auto Pods in the studio that is open', () => {
    const nav = buildNav(['HOST'], { autoPods: true, badges: { 'auto-pods': waiting } });
    const row = group(nav, 'studioMenu.group.pods')?.children?.find((child) => child.to === '/host/auto-pods');
    expect(row?.badge).toEqual(waiting);
  });

  it('shows no badge without one, or when the count is not there', () => {
    expect(requestsRow(buildNav(['VENUE_OWNER']))?.badge).toBeUndefined();
    expect(requestsRow(buildNav(['VENUE_OWNER'], { badges: { 'slot-requests': null } }))?.badge).toBeUndefined();
  });
});
