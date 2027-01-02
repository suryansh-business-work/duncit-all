import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';

import App from '../../src/App';
import { appConfig } from '../../src/config/app-config';
import { renderConsole } from './harness';

const EMPTY = {
  StoreAdminCombos: { storeAdminCombos: [] },
  StoreAdminBreeds: { storeAdminBreeds: [] },
  StoreAdminBanners: { storeAdminBanners: [] },
  StoreAdminBlogPosts: { storeAdminBlogPosts: [] },
  StorePortalOccasions: { storeOccasions: [] },
  StoreAdminFeedback: { storeAdminFeedback: [] },
  StoreReviewsTable: { storeReviewsTable: { total: 0, rows: [], __typename: 'StoreReviewTablePage' } },
  StoreAdminLinkTargets: { storeAdminLinkTargets: [] },
  StoreAdminCollections: { storeAdminCollections: [] },
  StoreAdminSections: { storeAdminSections: [{ id: 's', page: 'HOME', kind: 'BLOG', title: '', subtitle: '', items: [], collection_id: null, category_ids: [], product_limit: 12, discount_tiers: [], product_source: 'MANUAL', product_ids: [], sort_order: 0, is_active: false, starts_at: null, ends_at: '2027-01-01T00:00:00.000Z', __typename: 'StoreAdminSection' }] },
};

describe('the storefront pages of the console', () => {
  it.each([
    ['/banners', 'ecommPortal.banners.stripsEmpty'],
    ['/banners/page-banners', 'ecommPortal.banners.pagesEmpty'],
    ['/blog', 'ecommPortal.blog.empty'],
    ['/occasions', 'ecommPortal.occasions.empty'],
    ['/reviews', 'ecommPortal.reviews.subtitle'],
    ['/reviews/store', 'ecommPortal.reviews.storeEmpty'],
    ['/sections/home', 'ecommPortal.homePage.schedule'],
    ['/sections/about', 'ecommPortal.sections.aboutSubtitle'],
    ['/combos', 'ecommPortal.combos.empty'],
    ['/breeds', 'ecommPortal.breeds.empty'],
    ['/offer-popup', 'ecommPortal.offerPopup.contactsHint'],
    ['/coupons', 'ecommPortal.coupons.subtitle'],
  ])('%s opens its page', async (path, words) => {
    renderConsole(<App />, EMPTY, path);
    expect(await screen.findByText(words)).toBeTruthy();
  });

  it('are all in the sidebar', () => {
    const storefront = appConfig.nav.find((entry) => entry.label === 'Storefront');
    expect(storefront?.children?.map((child) => child.to)).toEqual(['/sections', '/banners', '/occasions', '/blog', '/breeds', '/reviews']);
    const marketing = appConfig.nav.find((entry) => entry.label === 'Marketing');
    expect(marketing?.children?.map((child) => child.to)).toEqual(['/coupons', '/combos', '/offer-popup', '/carts', '/stock-alerts', '/autoship', '/newsletter']);
  });
});
