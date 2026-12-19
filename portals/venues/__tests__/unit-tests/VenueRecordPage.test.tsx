import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The record page hands the shared venue page its extra tabs. The shared page
 * and the food and rental desks are other packages' subjects, so they are
 * stand-ins that expose the props they were given.
 */
interface ExtraTab {
  value: string;
  label: string;
  render: () => ReactNode;
}
interface Venue {
  id: string;
  offers_food: boolean;
}

const captured = vi.hoisted(() => ({
  extraTabs: null as null | ((venue: Venue) => ExtraTab[]),
  canGovern: true,
  roles: undefined as string[] | undefined,
}));

vi.mock('@duncit/entity-consoles', () => ({
  VenueDetailsPage: ({ extraTabs }: { extraTabs: (venue: Venue) => ExtraTab[] }) => {
    captured.extraTabs = extraTabs;
    return null;
  },
  useConsoleAccess: () => ({ canGovern: captured.canGovern }),
}));
vi.mock('@duncit/venue-food', () => ({
  VenueFoodMenu: () => null,
  VenueFoodDashboard: () => null,
  VenueFoodOrders: () => null,
  VenueFoodCoupons: () => null,
}));
vi.mock('@duncit/venue-rentals', () => ({ VenueRentalDesk: () => null }));
vi.mock('@duncit/venue-smart/cameras', () => ({ AdminVenueLive: () => null }));
vi.mock('@duncit/venue-smart/plans', () => ({ AdminVenuePlan: () => null }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: captured.roles ? { roles: captured.roles } : null }) }));
vi.mock('@duncit/buttons', () => ({ DuncitButton: () => null }));
vi.mock('@duncit/logs', () => ({ logs: { portal: { venues: 'venues-logger' } } }));
vi.mock('@duncit/shell', () => ({
  useTranslation: () => ({ t: (key: string) => `t:${key}` }),
  BannerKitPanel: () => null,
  PodBannersPanel: () => null,
}));

import { VenueFoodCoupons, VenueFoodDashboard, VenueFoodMenu, VenueFoodOrders } from '@duncit/venue-food';
import { VenueRentalDesk } from '@duncit/venue-rentals';
import { BannerKitPanel, PodBannersPanel } from '@duncit/shell';
import { AdminVenueLive } from '@duncit/venue-smart/cameras';
import { AdminVenuePlan } from '@duncit/venue-smart/plans';
import VenueRecordPage from '../../src/VenueRecordPage';

const tabsFor = (venue: Venue): ExtraTab[] => {
  renderToStaticMarkup(
    <MemoryRouter>
      <VenueRecordPage />
    </MemoryRouter>,
  );
  if (!captured.extraTabs) throw new Error('the venue page was never given its extra tabs');
  return captured.extraTabs(venue);
};
const elementOf = (tab: ExtraTab): ReactElement<Record<string, unknown>> => {
  const node = tab.render();
  if (!isValidElement<Record<string, unknown>>(node)) throw new Error(`tab ${tab.value} did not render an element`);
  return node;
};

/** The Plan & usage tab: how the live camera picture travels, then the plan. */
const planTabOf = (venueId: string) => {
  const stack = elementOf(tabsFor({ id: venueId, offers_food: false })[0]);
  const [live, plan] = stack.props.children as ReactElement<Record<string, unknown>>[];
  return { key: stack.key, live, plan };
};

beforeEach(() => {
  captured.extraTabs = null;
  captured.canGovern = true;
  captured.roles = ['SUPER_ADMIN'];
});

describe('VenueRecordPage', () => {
  it('gives a venue that serves no food its plan, the menu, where food is switched on, and the rental desk', () => {
    const tabs = tabsFor({ id: 'v1', offers_food: false });
    expect(tabs.map((tab) => tab.value)).toEqual(['plan', 'foodMenu', 'rentedItems', 'bannerKit', 'banners']);
    expect(tabs.map((tab) => tab.label)).toEqual([
      't:venuePlans.console.tab',
      't:venueFoodOwner.menu.title',
      't:venueRentals.items.pageTitle',
      't:shell.bannerKit.title',
      't:shell.podBanners.title',
    ]);
  });

  it('adds the food dashboard, order board and coupons for a venue that serves food, in that order', () => {
    const tabs = tabsFor({ id: 'v1', offers_food: true });
    expect(tabs.map((tab) => tab.value)).toEqual([
      'plan',
      'foodMenu',
      'foodDashboard',
      'foodOrders',
      'foodCoupons',
      'rentedItems',
      'bannerKit',
      'banners',
    ]);
    expect(tabs.map((tab) => tab.label)).toEqual([
      't:venuePlans.console.tab',
      't:venueFoodOwner.menu.title',
      't:venueFoodOwner.dashboard.title',
      't:venueFoodOwner.orders.title',
      't:venueFoodOwner.coupons.title',
      't:venueRentals.items.pageTitle',
      't:shell.bannerKit.title',
      't:shell.podBanners.title',
    ]);
  });

  it('opens the menu as an admin with the status-only payment account, keyed by the venue', () => {
    const [, menu] = tabsFor({ id: 'v7', offers_food: false });
    const element = elementOf(menu);
    expect(element.type).toBe(VenueFoodMenu);
    expect(element.key).toBe('v7');
    expect(element.props).toMatchObject({
      venueId: 'v7',
      surface: 'venues',
      mode: 'admin',
      account: { kind: 'status' },
      logger: 'venues-logger',
    });
  });

  it('offers an unapproved venue a way to edit it from the menu tab', () => {
    const [, menu] = tabsFor({ id: 'v7', offers_food: false });
    const action = (elementOf(menu).props.notApprovedAction as ReactElement<Record<string, unknown>>);
    expect(action.props).toMatchObject({ to: '/venues/v7/edit', size: 'small', color: 'inherit' });
    expect(action.props.children).toBe('t:venueFoodOwner.common.editVenue');
  });

  it('points each food desk at the venue, under the console surface', () => {
    const tabs = tabsFor({ id: 'v9', offers_food: true });
    const byValue = new Map(tabs.map((tab) => [tab.value, elementOf(tab)]));

    const dashboard = byValue.get('foodDashboard');
    expect(dashboard?.type).toBe(VenueFoodDashboard);
    expect(dashboard?.key).toBe('v9');
    expect(dashboard?.props).toMatchObject({ venueId: 'v9', logger: 'venues-logger' });

    const orders = byValue.get('foodOrders');
    expect(orders?.type).toBe(VenueFoodOrders);
    expect(orders?.key).toBe('v9');
    expect(orders?.props).toMatchObject({ venueId: 'v9', surface: 'venues', canRefund: true });

    const coupons = byValue.get('foodCoupons');
    expect(coupons?.type).toBe(VenueFoodCoupons);
    expect(coupons?.key).toBe('v9');
    expect(coupons?.props).toMatchObject({ venueId: 'v9', surface: 'venues' });
  });

  it('keeps the refund off the order board for a console editor, which the server would refuse', () => {
    captured.canGovern = false;
    const orders = tabsFor({ id: 'v9', offers_food: true }).find((tab) => tab.value === 'foodOrders');
    expect(elementOf(orders as ExtraTab).props).toMatchObject({ canRefund: false });
  });

  it('opens the venue’s plan with its POS link on the Partners console, and money only for those who may record it', () => {
    const { key, plan } = planTabOf('v4');
    expect(plan.type).toBe(AdminVenuePlan);
    expect(key).toBe('v4');
    expect(plan.props).toEqual({ venueId: 'v4', posOrigin: 'http://localhost:2005', canRecord: true, logger: 'venues-logger' });

    captured.roles = ['ALL_VENUES_ACCESS'];
    expect(planTabOf('v4').plan.props).toMatchObject({ canRecord: false });
    captured.roles = undefined;
    expect(planTabOf('v4').plan.props).toMatchObject({ canRecord: false });
  });

  it('lets staff choose how the venue’s live camera picture travels, above the plan', () => {
    const { live } = planTabOf('v4');
    expect(live.type).toBe(AdminVenueLive);
    expect(live.props).toEqual({ venueId: 'v4', logger: 'venues-logger' });
  });

  it('opens the rental desk as an admin for the venue', () => {
    const tabs = tabsFor({ id: 'v3', offers_food: false });
    const rentals = elementOf(tabs.find((tab) => tab.value === 'rentedItems') as ExtraTab);
    expect(rentals.type).toBe(VenueRentalDesk);
    expect(rentals.key).toBe('v3');
    expect(rentals.props).toMatchObject({ venueId: 'v3', surface: 'venues', mode: 'admin' });
  });

  it("opens the venue's banner kit as the console's record, and its Banners on the venue's pods", () => {
    const tabs = tabsFor({ id: 'v5', offers_food: false });
    const byValue = new Map(tabs.map((tab) => [tab.value, elementOf(tab)]));

    const kit = byValue.get('bannerKit');
    expect(kit?.type).toBe(BannerKitPanel);
    expect(kit?.key).toBe('v5');
    expect(kit?.props).toEqual({ entity: 'VENUE', mode: 'console', id: 'v5' });

    const banners = byValue.get('banners');
    expect(banners?.type).toBe(PodBannersPanel);
    expect(banners?.key).toBe('v5');
    expect(banners?.props).toEqual({ filter: { field: 'venue_id', value: 'v5' } });
  });
});
