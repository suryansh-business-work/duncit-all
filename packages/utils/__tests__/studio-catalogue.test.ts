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
  studioOptionFlagKey,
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
  it('groups the Venue Studio as agreed: Insights, Venues, Pods (with the Calendar), Requests, Food, Venue Smart, Finance', () => {
    expect(groupOf('VENUE')).toEqual({
      insights: ['dashboard'],
      venues: ['venues', 'plans', 'features', 'type-capacity', 'opening-hours', 'amenities', 'leaves', 'fees', 'price-rules', 'settings', 'publish', 'banner-kit', 'verification'],
      pods: ['pods', 'calendar', 'chat', 'rented-items', 'banners'],
      requests: ['slot-requests', 'pod-requests', 'change-requests', 'auto-pods', 'nearby'],
      food: ['food-dashboard', 'food-menu', 'food-orders', 'food-coupons', 'food-settings'],
      smart: ['smart-live-desk', 'smart-pos', 'smart-kitchen', 'smart-tables', 'smart-devices', 'smart-cameras', 'smart-insights', 'smart-reputation', 'smart-pos-settings'],
      finance: ['earnings', 'withdrawal'],
    });
  });

  it('groups the Host Studio: Insights, Pods, Requests, Profile, Finance', () => {
    expect(groupOf('HOST')).toEqual({
      insights: ['dashboard'],
      pods: ['create', 'pods', 'requested', 'drafts', 'auto-pods'],
      requests: ['pod-requests', 'event-requests', 'change-requests', 'nearby'],
      profile: ['publish', 'banner-kit', 'banners', 'categories', 'verification'],
      finance: ['share', 'withdrawal'],
    });
  });

  it('groups the Brand and Club Admin Studios', () => {
    expect(groupOf('ECOMM')).toEqual({
      insights: ['dashboard'],
      brands: ['brands', 'integrations', 'warehouses', 'verification'],
      orders: ['orders', 'returns', 'deletion-refunds'],
      finance: ['withdrawal'],
    });
    expect(groupOf('CLUB')).toEqual({
      insights: ['dashboard'],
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
  });
});

describe('STUDIO_SHARED_SECTIONS', () => {
  it('ends every studio with MCP, Help, Gig Jobs and Earn, each opening the same screen everywhere', () => {
    expect(
      STUDIO_SHARED_SECTIONS.map((section) => [section.key, section.items.map((item) => [item.path, item.route, item.portal])]),
    ).toEqual([
      ['mcp', [['/mcp', 'Mcp', '/mcp']]],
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
  it('draws a studio’s groups in its order, each under its heading', () => {
    const sections = studioMenuSections('VENUE', STUDIO_OPTION_LIST.VENUE);
    expect(sections.map((section) => [section.key, section.labelKey])).toEqual([
      ['insights', 'studioMenu.group.insights'],
      ['venues', 'studioMenu.group.venues'],
      ['pods', 'studioMenu.group.pods'],
      ['requests', 'studioMenu.group.requests'],
      ['food', 'studioMenu.group.food'],
      ['smart', 'studioMenu.group.smart'],
      ['finance', 'studioMenu.group.finance'],
    ]);
    expect(sections.flatMap((section) => section.items)).toHaveLength(STUDIO_OPTION_LIST.VENUE.length);
  });

  it('leaves out a group with nothing in it', () => {
    const onlyMoney = STUDIO_OPTION_LIST.HOST.filter((option) => option.group === 'finance');
    expect(studioMenuSections('HOST', onlyMoney).map((section) => section.key)).toEqual(['finance']);
    expect(studioMenuSections('HOST', [])).toEqual([]);
  });

  it('names a heading for every group, Insights included', () => {
    expect(studioGroupLabelKey('insights')).toBe('studioMenu.group.insights');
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

  it('keeps every option in the apps but Venue Smart: one with no app screen opens the Partner console', () => {
    for (const mode of MODES) {
      expect(studioOptionsFor(mode, [ROLE[mode]], { autoPods: true })).toEqual(
        STUDIO_OPTION_LIST[mode].filter((option) => option.group !== 'smart'),
      );
    }
  });

  it('hides each Venue Smart option until one of its flags is listed and on, on the console and in the apps', () => {
    const smart = (flags: { key: string; enabled?: boolean | null }[], surface: 'flags' | 'appFlags') =>
      studioOptionsFor('VENUE', ['VENUE_OWNER'], { autoPods: true, [surface]: flags })
        .filter((option) => option.group === 'smart')
        .map((option) => option.key);
    for (const surface of ['flags', 'appFlags'] as const) {
      expect(smart([], surface)).toEqual([]);
      expect(smart([{ key: 'venue_smart_pos', enabled: false }, { key: 'venue_smart_reports', enabled: null }], surface)).toEqual([]);
      expect(smart([{ key: 'venue_smart_pos', enabled: true }], surface)).toEqual(['smart-pos', 'smart-pos-settings']);
      // Live Desk shows while any part of it has its flag on: footfall, tables, reports, kitchen orders or either camera kind.
      for (const flag of ['venue_smart_footfall', 'venue_smart_tables', 'venue_smart_reports', 'venue_smart_kitchen_orders', 'venue_smart_phone_cameras', 'venue_smart_network_cameras']) {
        expect(smart([{ key: flag, enabled: true }], surface)).toContain('smart-live-desk');
      }
      // POS alone and table monitoring alone have nothing for it to show.
      expect(smart([{ key: 'venue_smart_table_monitoring', enabled: true }], surface)).toEqual([]);
      // Cameras show while either camera kind is on.
      expect(smart([{ key: 'venue_smart_network_cameras', enabled: true }], surface)).toEqual(['smart-live-desk', 'smart-cameras']);
    }
    // Its Studio flag still hides an option whose Venue Smart flag is on.
    expect(
      studioOptionsFor('VENUE', ['VENUE_OWNER'], {
        autoPods: true,
        flags: [{ key: 'venue_smart_tables', enabled: true }, { key: 'studio_venue_smart_tables', enabled: false }],
      }).map((option) => option.key),
    ).not.toContain('smart-tables');
  });

  it('opens Host Share and Your Categories on their own Partner pages, as the apps do', () => {
    const portal = (key: string) => STUDIO_OPTION_LIST.HOST.find((option) => option.key === key)?.portal;
    expect(portal('share')).toBe('/host/share');
    expect(portal('categories')).toBe('/host/categories');
  });

  it('gives every former Partner-only page an app screen and its own app flag', () => {
    const flagged = MODES.flatMap((mode) => STUDIO_OPTION_LIST[mode].filter((option) => option.appFlag));
    expect(flagged.map((option) => option.portal).sort()).toEqual(
      [
        '/ecomm-brand', '/ecomm-brand/deletion-refunds', '/ecomm-brand/integrations', '/ecomm-brand/returns',
        '/host/banner-kit', '/host/banners', '/host/event-requests',
        '/venues/amenities', '/venues/banner-kit', '/venues/banners', '/venues/calendar', '/venues/leaves',
        '/venues/opening-hours', '/venues/price-rules', '/venues/type-capacity',
      ],
    );
    for (const option of flagged) {
      expect(option.path).toMatch(/^\//);
      expect(option.route).toBeTruthy();
    }
    // Opening hours came out of Type & Capacity and shares its switch, so an admin who hid that page keeps both hidden.
    const switches = flagged.filter((option) => option.key !== 'opening-hours').map((option) => option.appFlag);
    expect(new Set(switches).size).toBe(switches.length);
    expect(flagged.find((option) => option.key === 'opening-hours')?.appFlag).toBe(flagged.find((option) => option.key === 'type-capacity')?.appFlag);
    // No option may lack an app screen: nothing opens the Partner app.
    const noScreen = MODES.flatMap((mode) => STUDIO_OPTION_LIST[mode]).filter((option) => !option.path || !option.route);
    expect(noScreen.map((option) => option.key)).toEqual([]);
  });

  it('hides an option in the apps only when its app flag is switched off', () => {
    const keys = (flags: Record<string, boolean | null>) =>
      studioOptionsFor('HOST', ['HOST'], {
        autoPods: true,
        appFlags: Object.entries(flags).map(([key, enabled]) => ({ key, enabled })),
      }).map((option) => option.key);
    expect(keys({ app_studio_host_banners: false })).not.toContain('banners');
    expect(keys({ app_studio_host_banners: false })).toContain('banner-kit');
    expect(keys({ app_studio_host_banners: true })).toContain('banners');
    // A server that has no row for the flag, or no switch position, keeps the option.
    expect(keys({})).toEqual(STUDIO_OPTION_LIST.HOST.map((option) => option.key));
    expect(keys({ app_studio_host_banners: null })).toContain('banners');
    // An option with no app flag ignores the list.
    expect(keys({ app_studio_host_event_requests: false, unrelated: false })).toContain('create');
    expect(keys({ app_studio_host_event_requests: false })).not.toContain('event-requests');
  });

  it('keeps Auto Pods hidden with its flag off even when every app flag is on', () => {
    const keys = studioOptionsFor('VENUE', ['VENUE_OWNER'], {
      autoPods: false,
      appFlags: [{ key: 'app_studio_venue_calendar', enabled: true }],
    }).map((option) => option.key);
    expect(keys).not.toContain('auto-pods');
    expect(keys).toContain('calendar');
  });

  it('names each option its own Studio flag: studio, then the option key with underscores', () => {
    expect(studioOptionFlagKey('VENUE', 'price-rules')).toBe('studio_venue_price_rules');
    expect(studioOptionFlagKey('HOST', 'create')).toBe('studio_host_create');
    expect(studioOptionFlagKey('ECOMM', 'deletion-refunds')).toBe('studio_brand_deletion_refunds');
    expect(studioOptionFlagKey('CLUB', 'monitoring')).toBe('studio_club_monitoring');
    // The same option in two studios (Withdrawal) is switched per studio.
    const all = MODES.flatMap((mode) => STUDIO_OPTION_LIST[mode].map((option) => studioOptionFlagKey(mode, option.key)));
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((key) => /^studio_[a-z_]+$/.test(key))).toBe(true);
  });

  it('hides an option on the Partner console when its Studio flag is off, keeping app-only flags', () => {
    const keys = (flags: Record<string, boolean | null>) =>
      studioOptionsFor('VENUE', ['VENUE_OWNER'], {
        autoPods: true,
        flags: Object.entries(flags).map(([key, enabled]) => ({ key, enabled })),
      }).map((option) => option.key);
    expect(keys({ studio_venue_food_menu: false })).not.toContain('food-menu');
    expect(keys({ studio_venue_food_menu: false })).toContain('food-orders');
    expect(keys({ studio_venue_food_menu: true, studio_venue_withdrawal: null })).toEqual(keys({}));
    // `flags` is the console's list: an app-only flag off does not hide the option there.
    expect(keys({ app_studio_venue_calendar: false })).toContain('calendar');
    // Another studio's flag with the same option key leaves this studio alone.
    expect(keys({ studio_host_withdrawal: false })).toContain('withdrawal');
  });

  it('hides an option in the apps when its Studio flag is off in the list the apps pass', () => {
    const keys = studioOptionsFor('CLUB', ['CLUB_ADMIN'], {
      autoPods: true,
      appFlags: [{ key: 'studio_club_monitoring', enabled: false }],
    }).map((option) => option.key);
    expect(keys).not.toContain('monitoring');
    expect(keys).toContain('clubs');
  });

  it('hides a flagged option when either its Studio flag or its app flag is off', () => {
    const keys = (appFlags: { key: string; enabled: boolean }[]) =>
      studioOptionsFor('HOST', ['HOST'], { autoPods: true, appFlags }).map((option) => option.key);
    expect(keys([{ key: 'studio_host_banners', enabled: false }, { key: 'app_studio_host_banners', enabled: true }])).not.toContain('banners');
    expect(keys([{ key: 'studio_host_banners', enabled: true }, { key: 'app_studio_host_banners', enabled: false }])).not.toContain('banners');
    expect(keys([{ key: 'studio_host_banners', enabled: true }, { key: 'app_studio_host_banners', enabled: true }])).toContain('banners');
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
