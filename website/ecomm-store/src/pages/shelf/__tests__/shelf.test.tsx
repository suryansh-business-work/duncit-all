// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { NAVIGATION, PET, card, cards, searchPage } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';
import type { StoreSearchInput, StoreSearchPage } from '../../../graphql/catalog';

setUpStoreApp();

const BRAND = { id: 'brand-duncit', name: 'Duncit', count: 12, selected: false, __typename: 'StoreBrandCount' };
const DOGS = { id: 'pet-dogs', name: 'Dogs', slug: 'dogs', count: 10, selected: false, __typename: 'StorePetCount' };
const CATS = { ...DOGS, id: 'pet-cats', name: 'Cats', slug: 'cats' };
const SIZE = { id: 'size', name: 'Size', slug: 'size', options: [{ label: 'Small', slug: 'small', count: 3, selected: false, __typename: 'StoreFacetOption' }], __typename: 'StoreFacetPanel' };
const CATEGORY = { id: 'gear', name: 'Dog accessories', slug: 'gear', banner_url: '', description: 'Collars and beds.', seo_title: '', seo_description: '', parent: null, children: [], __typename: 'StoreCategoryPage' };

const page = (over: Partial<StoreSearchPage> = {}) => searchPage(cards(24), { total: 24, brands: [BRAND], facets: [SIZE], pet_types: [DOGS, CATS], ...over });
const openShelf = (path = '/shop', found: Partial<StoreSearchPage> = {}, answers = {}) => openStore(path, { EcommStoreSearch: { storeSearch: page(found) }, ...answers });
const filters = () => screen.findByRole('complementary', { name: 'Filter' });

describe('a shelf’s filters', () => {
  it('switch on and off from their chips beside the grid and live in the address', async () => {
    const { user, at, asked } = await openShelf('/shop?stock=1');
    const bar = await filters();
    expect(within(bar).getByRole('button', { name: 'In stock only' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(bar).getByRole('button', { name: 'On sale' }));
    await user.click(await within(bar).findByRole('button', { name: 'Cats' }));
    await waitFor(() => expect(asked('EcommStoreSearch').at(-1)).toMatchObject({ input: { in_stock_only: true, on_sale: true, pet_type: 'cats' } }));
    await user.click(within(bar).getByRole('button', { name: 'Cats' }));
    await user.click(within(bar).getByRole('button', { name: 'On sale' }));
    await user.click(within(bar).getByRole('button', { name: 'In stock only' }));
    expect(at()).toBe('/shop');
    // Sold-out products come last anyway: the shelf itself never offers this one.
    expect(within(bar).queryByRole('button', { name: 'In stock only' })).toBeNull();
    expect(within(bar).queryByRole('button', { name: 'Clear all' })).toBeNull();
  });

  it('leave out “On sale” when it would empty the shelf, and keep it while it is on', async () => {
    const { unmount } = await openShelf('/shop', { on_sale_count: 0 });
    expect(within(await filters()).queryByRole('button', { name: 'On sale' })).toBeNull();
    unmount();
    await openShelf('/shop?sale=1', { on_sale_count: 0 });
    expect(within(await filters()).getByRole('button', { name: 'On sale' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('offer the brands only where a link picked one, and take it off again', async () => {
    const { user, at } = await openShelf('/shop?q=bed&brand=brand-duncit');
    const bar = await filters();
    await user.click(await within(bar).findByRole('checkbox', { name: /Duncit/ }));
    expect(at()).toBe('/shop?q=bed');
    await waitFor(() => expect(within(bar).queryByRole('group', { name: 'Brand' })).toBeNull());
  });

  it('open in a sheet on a phone, which Escape and its cross both close', async () => {
    const { user, at } = await openShelf('/shop?q=bed');
    await screen.findAllByRole('article');
    const opener = screen.getByRole('button', { name: 'Filter' });
    expect(opener.getAttribute('aria-expanded')).toBe('false');
    await user.click(opener);
    const sheet = within(await screen.findByRole('dialog', { name: 'Filter' }));
    await user.click(sheet.getByRole('checkbox', { name: /Small/ }));
    expect(at()).toContain('f_size=small');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filter' })).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Filter' }));
    await user.click(await screen.findByRole('button', { name: 'Close filters' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filter' })).toBeNull());
    await user.click(within(await filters()).getByRole('button', { name: 'Clear all' }));
    expect(at()).toBe('/shop?q=bed');
  });

  it('fold a long list, keeping the ticked one in sight, and find one breed in it', async () => {
    const breeds = ['Pug', 'Pomeranian', ...Array.from({ length: 12 }, (_, n) => `Breed ${n}`)].map((label) => ({ label, slug: label.toLowerCase().replaceAll(' ', '-'), count: 2, selected: label === 'Breed 11', __typename: 'StoreFacetOption' }));
    const { user, at } = await openShelf('/shop', { facets: [{ id: 'breed', name: 'Breed', slug: 'breed', options: breeds, __typename: 'StoreFacetPanel' } as never] });
    const panel = within(await within(await filters()).findByRole('group', { name: 'Breed' }));
    // The first six, and the ticked one from further down.
    expect(panel.getAllByRole('checkbox')).toHaveLength(7);
    expect(panel.getByRole('checkbox', { name: /Breed 11/ })).toBeTruthy();
    const more = panel.getByRole('button', { name: 'Show all 14' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await user.click(more);
    expect(panel.getAllByRole('checkbox')).toHaveLength(14);
    await user.click(panel.getByRole('button', { name: 'Show fewer' }));
    expect(panel.getAllByRole('checkbox')).toHaveLength(7);
    await user.type(panel.getByRole('textbox', { name: 'Find in Breed' }), 'zebra');
    expect(panel.getByRole('status').textContent).toBe('Nothing by that name');
    expect(panel.queryByRole('button', { name: /^Show/ })).toBeNull();
    await user.clear(panel.getByRole('textbox', { name: 'Find in Breed' }));
    await user.type(panel.getByRole('textbox', { name: 'Find in Breed' }), 'PUG');
    await user.click(panel.getByRole('checkbox', { name: /Pug/ }));
    expect(at()).toBe('/shop?f_breed=pug');
  });

  it('cap the price from the slider, and lift the cap at its top end', async () => {
    const { at } = await openShelf('/shop?max=500');
    const slider = (await within(await filters()).findByRole('slider', { name: 'Highest price' })) as HTMLInputElement;
    expect(slider.value).toBe('500');
    fireEvent.change(slider, { target: { value: 700 } });
    fireEvent.mouseUp(slider);
    fireEvent.keyUp(slider);
    await waitFor(() => expect(at()).toBe('/shop?max=700'));
    fireEvent.change(slider, { target: { value: 1299 } });
    await waitFor(() => expect(at()).toBe('/shop'));
  });

  it('offer only what the shelf can be narrowed by', async () => {
    await openShelf('/c/gear', { brands: [], facets: [{ ...SIZE, options: [] }], pet_types: [DOGS], price_max: 0 }, { EcommStoreCategory: { storeCategory: CATEGORY } });
    await screen.findAllByRole('article');
    const bar = await filters();
    expect(within(bar).queryByRole('button', { name: 'Dogs' })).toBeNull();
    expect(within(bar).queryByRole('slider')).toBeNull();
    for (const name of ['Brand', 'Size']) expect(within(bar).queryByRole('group', { name })).toBeNull();
  });

  it('keep the one pet in force, so it can be let go', async () => {
    const { user, at } = await openShelf('/shop?pet=pet-dogs', { pet_types: [{ ...DOGS, slug: undefined, selected: true }] });
    await user.click(await within(await filters()).findByRole('button', { name: 'Dogs' }));
    expect(at()).toBe('/shop');
  });

  it('leave out the pet and the brand the address already fixes', async () => {
    const { unmount } = await openShelf('/pet/dogs', {}, { EcommStoreNavigation: { storeNavigation: { ...NAVIGATION, pet_types: [PET, { ...PET, id: 'pet-cats', name: 'Cats', slug: 'cats' }] } }, EcommStorePetType: { storePetType: { ...PET, description: '', categories: [{ id: 'gear', name: 'Gear', slug: 'gear', image_url: 'https://img.test/g.jpg', __typename: 'StoreCategoryTile' }], __typename: 'StorePetTypePage' } } });
    expect(within(await filters()).queryByRole('button', { name: 'Cats' })).toBeNull();
    const others = screen.getByRole('list', { name: 'Pet' });
    expect(within(others).getByRole('link', { name: 'Dogs' }).getAttribute('aria-current')).toBe('page');
    expect(within(others).getByRole('link', { name: 'Cats' }).getAttribute('aria-current')).toBeNull();
    const chips = screen.getByTestId('pet-category-chips');
    expect(within(chips).getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    unmount();
    await openShelf('/brand/duncit', {}, { EcommStoreBrands: { storeBrands: [{ id: 'brand-duncit', name: 'Duncit', slug: 'duncit', logo_url: '', tagline: '', __typename: 'StoreBrandInfo' }] } });
    expect(within(await filters()).queryByRole('group', { name: 'Brand' })).toBeNull();
  });

  it('pick an aisle of the pet and let it go again', async () => {
    const { user, at } = await openShelf('/pet/dogs', {}, { EcommStorePetType: { storePetType: { ...PET, description: '', categories: [{ id: 'gear', name: 'Gear', slug: 'gear', image_url: '', __typename: 'StoreCategoryTile' }], __typename: 'StorePetTypePage' } } });
    await user.click(await screen.findByTestId('pet-category-chip-gear'));
    expect(at()).toBe('/pet/dogs?cat=gear');
    expect(screen.getByTestId('pet-category-chip-gear').getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByTestId('pet-category-chip-all'));
    expect(at()).toBe('/pet/dogs');
  });
});

describe('a shelf’s order', () => {
  it('starts as the server sorted it and changes from the menu', async () => {
    const { user, at } = await openShelf('/shop', { sort: 'BESTSELLING' });
    const sort = await screen.findByRole('combobox', { name: 'Sort by' });
    await waitFor(() => expect(sort.textContent).toContain('Best selling'));
    await user.click(sort);
    await user.click(await screen.findByRole('option', { name: 'Price: low to high' }));
    expect(at()).toBe('/shop?sort=PRICE_ASC');
  });
});

describe('a shelf’s products', () => {
  const paged = (total: number) => ({ input }: { input: StoreSearchInput }) => {
    const n = input.page ?? 1;
    const count = Math.max(0, Math.min(24, total - (n - 1) * 24));
    return { storeSearch: page({ items: cards(count, `page${n}`), total, page: n }) };
  };

  it('grow under the first page until all of them show', async () => {
    const { user, at } = await openStore('/shop', { EcommStoreSearch: paged(60) });
    expect(await screen.findByText('Showing 24 of 60')).toBeTruthy();
    expect(screen.getAllByText('60 products').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Show 24 more' }));
    expect(await screen.findByText('Showing 48 of 60')).toBeTruthy();
    expect(at()).toBe('/shop?page=2');
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(48));
    await user.click(screen.getByRole('button', { name: 'Show 12 more' }));
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(60));
    expect(screen.queryByRole('button', { name: /more$/ })).toBeNull();
  });

  it('keep what already shows when a further page fails', async () => {
    const answer = paged(60);
    await openStore('/shop?page=2', {
      EcommStoreSearch: (v: { input: StoreSearchInput }) => {
        if (v.input.page === 2) throw new Error('Page two is lost');
        return answer(v);
      },
    });
    expect((await screen.findByRole('alert')).textContent).toContain('Page two is lost');
    expect(screen.getAllByRole('article')).toHaveLength(24);
  });

  it('are answered with a way out when none match, and with the reason when none load', async () => {
    const { user, at, unmount } = await openShelf('/shop?stock=1', { items: [], total: 0 });
    expect(await screen.findByText('No products match')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Clear all' })[0]);
    expect(at()).toBe('/shop');
    unmount();
    await openStore('/shop', { EcommStoreSearch: () => { throw new Error('Shelf closed'); } });
    expect((await screen.findByRole('alert')).textContent).toContain('Shelf closed');
  });
});

describe('an aisle’s heading', () => {
  it('shows the way back, its words and its sub-aisles, with no banner', async () => {
    await openShelf('/c/gear', {}, {
      EcommStoreCategory: { storeCategory: { ...CATEGORY, banner_url: 'https://img.test/banner.jpg', parent: { id: 'dogs', name: 'All dog things', slug: 'dog-things', __typename: 'StoreRef' }, children: [{ id: 'beds', name: 'Beds', slug: 'beds', __typename: 'StoreRef' }] } },
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Dog accessories' })).toBeTruthy();
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(trail).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/', '/c/dog-things']);
    expect(within(trail).getByText('Dog accessories').getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Collars and beds.')).toBeTruthy();
    expect(document.querySelector('img[src="https://img.test/banner.jpg"]')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'More in this aisle' })).getByRole('link', { name: 'Beds' }).getAttribute('href')).toBe('/c/beds');
  });
});

describe('a collection’s heading', () => {
  it('shows its banner beside its name', async () => {
    const winter = { id: 'w', name: 'Winter', slug: 'winter', description: '', image_url: '', banner_url: 'https://img.test/winter.jpg', seo_title: '', seo_description: '', __typename: 'StoreCollectionPage' };
    await openShelf('/collections/winter', {}, { EcommStoreCollection: { storeCollection: winter } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Winter' })).toBeTruthy();
    expect(document.querySelector('img[src="https://img.test/winter.jpg"]')).toBeTruthy();
  });
});

describe('a product card', () => {
  const show = (over: Parameters<typeof card>[1]) => openShelf('/shop', { items: [card('bed', { title: 'Cosy bed', ...over })], total: 1 });
  const theCard = () => screen.findByRole('article');

  it('shows the offer, the rating and that few are left', async () => {
    await show({ rating: 4.8, rating_count: 1234, offer_text: 'Buy 2, save 10%', low_stock: true, hover_image_url: 'https://img.test/hover.jpg' });
    const bed = await theCard();
    expect(within(bed).getByText('Few left')).toBeTruthy();
    expect(within(bed).getByTestId('product-card-offer').textContent).toBe('Buy 2, save 10%');
    expect(within(bed).getByRole('img', { name: /4\.8/ }).textContent).toContain('(1.2K)');
    expect(within(bed).getByText('MRP ₹749')).toBeTruthy();
    expect(within(bed).getByText('33% off ₹749, the lowest price in the 30 days before')).toBeTruthy();
    expect(bed.querySelector('img[src="https://img.test/hover.jpg"]')).toBeTruthy();
  });

  it('shows one plain price when nothing is off', async () => {
    await show({ mrp: 0, discount_pct: 0, lowest_price_30d: null });
    const bed = await theCard();
    expect(bed.textContent).not.toContain('MRP');
    expect(bed.textContent).not.toContain('off');
  });

  it('claims no percentage from the MRP alone, and none without the price it is counted from', async () => {
    const { unmount } = await show({ discount_pct: 0, lowest_price_30d: null });
    expect((await theCard()).textContent).toContain('MRP ₹749');
    expect((await theCard()).textContent).not.toContain('off');
    unmount();
    await show({ discount_pct: 20, lowest_price_30d: null });
    expect((await theCard()).textContent).not.toContain('off');
  });

  it('tags a best seller the server worked out, ahead of few left', async () => {
    await show({ is_bestseller: true, low_stock: true });
    const bed = await theCard();
    expect(within(bed).getByText('Bestseller')).toBeTruthy();
    expect(within(bed).queryByText('Few left')).toBeNull();
  });

  it('explains its order one tap away, what counts most first', async () => {
    const { user, at } = await show({});
    await theCard();
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'How we order products' }));
    expect(at()).toBe('/how-we-order-products');
    expect(await screen.findByRole('heading', { level: 1, name: 'How we order products' })).toBeTruthy();
    const factors = within(within(screen.getByRole('main')).getByRole('list')).getAllByRole('listitem').map((li) => li.textContent);
    expect(factors).toHaveLength(5);
    expect(factors[0]).toContain('in stock');
    expect(factors[1]).toContain('featured');
    expect(factors[4]).toContain('newest');
    expect(screen.getByRole('heading', { name: 'The “Bestseller” tag' })).toBeTruthy();
  });

  it('shows where the prices of a product with sizes start', async () => {
    await show({ has_variants: true, mrp: 0, discount_pct: 0 });
    expect(within(await theCard()).getByText('From ₹499')).toBeTruthy();
  });

  it('says it is out of stock instead of offering to add it', async () => {
    await show({ in_stock: false, low_stock: true });
    const bed = await theCard();
    expect(within(bed).getByText('Out of stock')).toBeTruthy();
    expect(within(bed).queryByTestId('product-card-add')).toBeNull();
    expect(within(bed).queryByText('Few left')).toBeNull();
  });
});
