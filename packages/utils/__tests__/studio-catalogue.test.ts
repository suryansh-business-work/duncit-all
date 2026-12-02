import { describe, expect, it } from 'vitest';
import {
  STUDIO_GROUP_ORDER,
  STUDIO_OPTIONS_ENTRY,
  STUDIO_OPTION_LIST,
  STUDIO_SHARED_SECTIONS,
  findStudioOption,
  studioGroupLabelKey,
  studioMenuSections,
  studioOptionGroups,
  studioOptionsEntryFor,
  studioOptionsFor,
  type PartnerStudioMode,
} from '../src/studio-options';

const EVERY_ROLE = ['HOST', 'VENUE_OWNER', 'CLUB_ADMIN', 'ECOMM_MANAGER'];
const MODES: PartnerStudioMode[] = ['VENUE', 'HOST', 'CLUB', 'ECOMM'];
const ROLE: Record<PartnerStudioMode, string> = { VENUE: 'VENUE_OWNER', HOST: 'HOST', CLUB: 'CLUB_ADMIN', ECOMM: 'ECOMM_MANAGER' };
const keys = (mode: PartnerStudioMode) => STUDIO_OPTION_LIST[mode].map((option) => option.key);
const groupOf = (mode: PartnerStudioMode) =>
  Object.fromEntries(
    STUDIO_GROUP_ORDER[mode].map((group) => [
      group,
      STUDIO_OPTION_LIST[mode].filter((option) => option.group === group).map((option) => option.key),
    ]),
  );

describe('STUDIO_OPTION_LIST', () => {
  it('groups the Venue Studio as agreed: Venues, Pods, Requests, Food, Finance under Dashboard and Calendar', () => {
    expect(groupOf('VENUE')).toEqual({
      top: ['dashboard', 'calendar'],
      venues: ['venues', 'type-capacity', 'amenities', 'leaves', 'fees', 'price-rules', 'settings', 'publish', 'banner-kit', 'verification'],
      pods: ['pods', 'chat', 'rented-items', 'banners'],
      requests: ['slot-requests', 'pod-requests', 'change-requests', 'auto-pods', 'nearby'],
      food: ['food-dashboard', 'food-menu', 'food-orders', 'food-coupons', 'food-settings'],
      finance: ['earnings', 'withdrawal'],
    });
  });

  it('groups the Host Studio: Pods, Requests, Profile, Finance', () => {
    expect(groupOf('HOST')).toEqual({
      top: ['dashboard'],
      pods: ['create', 'pods', 'requested', 'drafts', 'auto-pods'],
      requests: ['pod-requests', 'event-requests', 'change-requests', 'nearby'],
      profile: ['publish', 'banner-kit', 'banners', 'categories', 'verification'],
      finance: ['share', 'withdrawal'],
    });
  });

  it('groups the Brand and Club Admin Studios', () => {
    expect(groupOf('ECOMM')).toEqual({
      top: ['dashboard'],
      brands: ['brands', 'integrations', 'warehouses', 'verification'],
      orders: ['orders', 'returns', 'deletion-refunds'],
      finance: ['withdrawal'],
    });
    expect(groupOf('CLUB')).toEqual({
      top: ['dashboard'],
      clubs: ['clubs', 'monitoring', 'verification'],
      requests: ['auto-pods', 'change-requests'],
      finance: ['withdrawal'],
    });
  });

  it('lists every option in its group order, so a flat list and the grouped menu agree', () => {
    for (const mode of MODES) {
      const grouped = STUDIO_GROUP_ORDER[mode].flatMap((group) =>
        STUDIO_OPTION_LIST[mode].filter((option) => option.group === group).map((option) => option.key),
      );
      expect(grouped).toEqual(keys(mode));
    }
  });

  it('gives every option a title, a hint, an info text, search words and a Partner console path', () => {
    for (const mode of MODES) {
      for (const option of STUDIO_OPTION_LIST[mode]) {
        expect(option.labelKey).toMatch(/^mweb\.studioOptions\./);
        expect(option.hintKey).toMatch(/^mweb\.studioOptions\..+Hint$/);
        expect(option.infoKey).toMatch(/^studioMenu\.info\./);
        expect(option.termsKey).toMatch(/^studioMenu\.terms\./);
        expect(option.portal.startsWith('/')).toBe(true);
      }
    }
  });

  it('never lists a key twice in one studio', () => {
    for (const mode of MODES) expect(new Set(keys(mode)).size).toBe(keys(mode).length);
  });

  it('gives an in-app option both an mWeb path and a native route, or neither', () => {
    for (const mode of MODES) {
      for (const option of STUDIO_OPTION_LIST[mode]) expect(Boolean(option.path)).toBe(Boolean(option.route));
    }
  });

  it('opens each studio’s Change Requests already filtered to that studio, on every surface', () => {
    expect((['VENUE', 'HOST', 'CLUB'] as const).map((mode) => findStudioOption(mode, 'change-requests'))).toEqual([
      expect.objectContaining({ path: '/venues/change-requests', route: 'VenueChangeRequests', portal: '/venues/change-requests' }),
      expect.objectContaining({ path: '/host/change-requests', route: 'HostChangeRequests', portal: '/host/change-requests' }),
      expect.objectContaining({ path: '/clubs/change-requests', route: 'ClubChangeRequests', portal: '/club-admin/change-requests' }),
    ]);
  });

  it('splits a host’s pods into Your Pods, Requested Pods and Draft Pods, each its own page', () => {
    const pages = ['pods', 'requested', 'drafts'].map((key) => findStudioOption('HOST', key));
    expect(pages.map((option) => [option?.path, option?.route, option?.portal])).toEqual([
      ['/host/pods', 'HostManage', '/host/pods'],
      ['/host/requested-pods', 'HostRequestedPods', '/host/requested-pods'],
      ['/host/draft-pods', 'HostDraftPods', '/host/draft-pods'],
    ]);
  });

  it('opens the Venue Dashboard at the same path the Partner app uses', () => {
    expect(findStudioOption('VENUE', 'dashboard')).toMatchObject({ path: '/venues/dashboard', portal: '/venues/dashboard', route: 'VenueManage' });
  });

  it('counts waiting work on Workshop & Event Requests and every Auto Pods row', () => {
    const badged = MODES.flatMap((mode) =>
      STUDIO_OPTION_LIST[mode].filter((option) => option.badge).map((option) => `${mode}:${option.key}:${option.badge}`),
    );
    expect(badged).toEqual(['VENUE:slot-requests:venueRequests', 'VENUE:auto-pods:autoPods', 'HOST:auto-pods:autoPods', 'CLUB:auto-pods:autoPods']);
  });

  it('gives no studio a Venue Offer Pricing option: Duncit staff set it in the Venues and Hosts consoles', () => {
    for (const mode of MODES) expect(keys(mode)).not.toContain('offer-pricing');
  });

  it('puts the food desk in its own Food group, only in the Venue Studio', () => {
    const food = MODES.flatMap((mode) =>
      STUDIO_OPTION_LIST[mode].filter((option) => option.group === 'food').map((option) => `${mode}:${option.key}`),
    );
    expect(food).toEqual(['food-dashboard', 'food-menu', 'food-orders', 'food-coupons', 'food-settings'].map((key) => `VENUE:${key}`));
  });

  it('opens Food Settings in every app, beside the Food Menu that no longer holds the food switch', () => {
    const settings = findStudioOption('VENUE', 'food-settings');
    expect(settings).toMatchObject({ path: '/venues/food-settings', route: 'VenueFoodSettings', portal: '/venues/food-settings' });
    expect(settings?.consoleOnly).toBeFalsy();
  });
});

describe('STUDIO_SHARED_SECTIONS', () => {
  it('ends every studio with Help, Gig Jobs and Earn, each opening the same screen everywhere', () => {
    expect(
      STUDIO_SHARED_SECTIONS.map((section) => [section.key, section.items.map((item) => [item.path, item.route, item.portal])]),
    ).toEqual([
      ['help', [['/faqs', 'Faqs', '/faqs'], ['/support', 'Support', '/support'], ['/policies', 'Policies', '/policies']]],
      ['gigs', [['/gigs', 'GigJobs', '/gigs'], ['/gigs/new', 'GigJobForm', '/gigs/new'], ['/gigs/mine', 'MyGigJobs', '/gigs/mine']]],
      ['earn', [['/earn', 'Earn', '/earn']]],
    ]);
    for (const section of STUDIO_SHARED_SECTIONS) {
      expect(section.labelKey).toBe(`studioMenu.group.${section.key}`);
      for (const item of section.items) {
        expect(item.labelKey).toMatch(/^studioMenu\.shared\./);
        expect(item.hintKey).toBe(`${item.labelKey}Hint`);
        expect(item.infoKey).toMatch(/^studioMenu\.info\./);
      }
    }
  });
});

describe('studioMenuSections', () => {
  it('draws a studio’s groups in its order, the top row without a heading', () => {
    const sections = studioMenuSections('VENUE', STUDIO_OPTION_LIST.VENUE);
    expect(sections.map((section) => [section.key, section.labelKey])).toEqual([
      ['top', null],
      ['venues', 'studioMenu.group.venues'],
      ['pods', 'studioMenu.group.pods'],
      ['requests', 'studioMenu.group.requests'],
      ['food', 'studioMenu.group.food'],
      ['finance', 'studioMenu.group.finance'],
    ]);
    expect(sections.flatMap((section) => section.items)).toHaveLength(STUDIO_OPTION_LIST.VENUE.length);
  });

  it('leaves out a group with nothing in it', () => {
    const onlyMoney = STUDIO_OPTION_LIST.HOST.filter((option) => option.group === 'finance');
    expect(studioMenuSections('HOST', onlyMoney).map((section) => section.key)).toEqual(['finance']);
    expect(studioMenuSections('HOST', [])).toEqual([]);
  });

  it('names a heading for every group but the top row', () => {
    expect(studioGroupLabelKey('top')).toBeNull();
    expect(studioGroupLabelKey('food')).toBe('studioMenu.group.food');
  });
});

describe('studioOptionsEntryFor', () => {
  it('is the studio’s All options entry while the user holds it', () => {
    expect(studioOptionsEntryFor('VENUE', ['VENUE_OWNER'])).toBe(STUDIO_OPTIONS_ENTRY.VENUE);
    expect(studioOptionsEntryFor('VENUE', ['VENUE_OWNER'])).toMatchObject({ path: '/venues/options', route: 'VenueOptions', portal: '/venues/options' });
  });

  it('is null in User mode and once the studio role is revoked', () => {
    expect(studioOptionsEntryFor('USER', EVERY_ROLE)).toBeNull();
    expect(studioOptionsEntryFor('CLUB', ['HOST'])).toBeNull();
  });
});

describe('studioOptionsFor', () => {
  it('keeps Auto Pods only while the flag is on', () => {
    expect(studioOptionsFor('HOST', ['HOST'], { autoPods: true }).map((option) => option.key)).toContain('auto-pods');
    const off = studioOptionsFor('HOST', ['HOST'], { autoPods: false }).map((option) => option.key);
    expect(off).not.toContain('auto-pods');
    expect(off).toContain('create');
  });

  it('keeps every option in the apps: one with no app screen opens the Partner console', () => {
    for (const mode of MODES) {
      expect(studioOptionsFor(mode, [ROLE[mode]], { autoPods: true })).toEqual([...STUDIO_OPTION_LIST[mode]]);
    }
  });

  it('leaves an app screen the Partner console has no page for out of the console', () => {
    const inConsole = studioOptionsFor('HOST', ['HOST'], { autoPods: true, console: true }).map((option) => option.key);
    const appOnly = STUDIO_OPTION_LIST.HOST.filter((option) => option.appOnly).map((option) => option.key);
    for (const key of appOnly) expect(inConsole).not.toContain(key);
    expect(inConsole.length + appOnly.length).toBe(STUDIO_OPTION_LIST.HOST.length);
  });

  it('is empty in User mode and for a studio the user does not hold', () => {
    expect(studioOptionsFor('USER', EVERY_ROLE, { autoPods: true })).toEqual([]);
    expect(studioOptionsFor('ECOMM', ['HOST'], { autoPods: true })).toEqual([]);
  });
});

describe('studioOptionGroups', () => {
  it('splits the venue options into the food desk and the rest, each in catalogue order', () => {
    const { main, food } = studioOptionGroups(STUDIO_OPTION_LIST.VENUE);
    expect(food.map((option) => option.key)).toEqual(['food-dashboard', 'food-menu', 'food-orders', 'food-coupons', 'food-settings']);
    expect(main.length + food.length).toBe(STUDIO_OPTION_LIST.VENUE.length);
    expect(studioOptionGroups([])).toEqual({ main: [], food: [] });
  });
});
