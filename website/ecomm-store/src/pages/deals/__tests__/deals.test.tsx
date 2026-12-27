// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { cards, searchPage, section, sectionItem } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';
import type { StoreSearchInput } from '../../../graphql/catalog';

setUpStoreApp();

const paged = (total: number) => ({ input }: { input: StoreSearchInput }) => {
  const n = input.page ?? 1;
  return { storeSearch: searchPage(cards(Math.max(0, Math.min(24, total - (n - 1) * 24)), `deal${n}`), { total, page: n }) };
};
const openDeals = (answers: Answers = {}, path = '/deals') => openStore(path, { EcommStoreHome: { storeHome: [] }, EcommStorePageSections: { storePageSections: [] }, EcommStoreSearch: paged(30), ...answers });

describe('/deals', () => {
  it('lists everything on sale, a page at a time', async () => {
    const { user } = await openDeals();
    expect(await screen.findByRole('heading', { level: 1, name: 'Deals' })).toBeTruthy();
    expect(await screen.findByText('Showing 24 of 30 deals')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Load more deals' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(30));
    expect(screen.queryByRole('button', { name: 'Load more deals' })).toBeNull();
  });

  it('ends quietly when the last page sold out meanwhile, and says why when it cannot load', async () => {
    const first = paged(30);
    const second = (answer: () => unknown) => ({ EcommStoreSearch: (v: { input: StoreSearchInput }) => (v.input.page === 2 ? answer() : first(v)) });
    const { user, unmount } = await openDeals(second(() => ({ storeSearch: searchPage([], { total: 30, page: 2 }) })));
    await user.click(await screen.findByRole('button', { name: 'Load more deals' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Load more deals' })).toBeNull());
    expect(screen.getAllByRole('article')).toHaveLength(24);
    unmount();
    const failed = await openDeals(second(() => { throw new Error('Deals are late'); }));
    await failed.user.click(await screen.findByRole('button', { name: 'Load more deals' }));
    expect(await screen.findByText('Deals are late')).toBeTruthy();
  });

  it('counts down to a live sale and narrows to its steps', async () => {
    const { user, at } = await openDeals({ EcommStoreHome: { storeHome: [section('FLASH_SALE', { title: 'Weekend sale', ends_at: '2099-01-01T00:00:00.000Z', discount_tiers: [20] })] } });
    expect(await screen.findByText('Weekend sale')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '20%+ off' }));
    expect(at()).toBe('/deals?min=20');
  });

  it('shows no clock for a sale nothing is in', async () => {
    const { asked } = await openDeals({ EcommStoreSearch: { storeSearch: searchPage([]) }, EcommStoreHome: { storeHome: [section('FLASH_SALE', { title: 'Empty sale', ends_at: '2099-01-01T00:00:00.000Z' })] } });
    await waitFor(() => expect(asked('EcommStoreSearch').some((v) => (v.input as StoreSearchInput).flash_sale === 'section-FLASH_SALE')).toBe(true));
    expect(screen.queryByText('Empty sale')).toBeNull();
  });

  it('shows no clock for a sale without an end', async () => {
    await openDeals({ EcommStoreHome: { storeHome: [section('FLASH_SALE', { title: 'Always on', discount_tiers: [20] })] } });
    expect(await screen.findByRole('button', { name: '20%+ off' })).toBeTruthy();
    expect(screen.queryByText('Always on')).toBeNull();
  });

  it('takes its title from the operator’s own heading', async () => {
    await openDeals({ EcommStorePageSections: { storePageSections: [section('PAGE_INTRO', { title: 'Year-end offers', items: [sectionItem('i', { image_url: 'https://img.test/i.jpg' })] })] } });
    const heading = await screen.findByRole('heading', { level: 1, name: 'Year-end offers' });
    expect(within(heading.closest('section') as HTMLElement).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Deals' })).toBeNull();
  });
});
