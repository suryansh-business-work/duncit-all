// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { NAVIGATION, SETTINGS, card, cartLine, cartOf, section, sectionItem } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';
import type { StoreHomeSection } from '../../../graphql/catalog';
import { kilosOf, packRates } from '../sections/packValue';

setUpStoreApp();

const openHome = (sections: StoreHomeSection[], answers: Answers = {}) => openStore('/', { EcommStoreHome: { storeHome: sections }, ...answers });
const region = (name: string) => screen.findByRole('region', { name });
const pack = (label: string, price: number) => ({ variant_id: label, label, price, mrp: price, discount_pct: 0, lowest_price_30d: null, in_stock: true, __typename: 'StoreCardOption' });

describe('what a size weighs', () => {
  it.each([
    ['400 g', 0.4],
    ['1.5 KG', 1.5],
    ['3kg', 3],
    ['Large', 0],
  ])('reads "%s" as %s kg', (label, kilos) => {
    expect(kilosOf(label)).toBe(kilos);
  });

  it('compares only packs with a weight and a price, smallest first', () => {
    const rates = packRates([pack('3 kg', 900), pack('400 g', 200), pack('1 kg', 400), pack('Combo', 100), pack('2 kg', 0)]);
    expect(rates.map(({ label, perKg, good, width }) => [label, perKg, good, width])).toEqual([
      ['400 g', 500, false, 100],
      ['1 kg', 400, false, 80],
      ['3 kg', 300, true, 60],
    ]);
    expect(packRates([pack('400 g', 200), pack('Large', 400)])).toEqual([]);
  });
});

describe('PACK_VALUE', () => {
  const food = card('food', { title: 'Puppy food · Chicken', options: [pack('400 g', 200), pack('3 kg', 900)] });

  it('charts what a kilo costs in each pack and leads to the product', async () => {
    await openHome([section('PACK_VALUE', { products: [food] })]);
    const band = within(await region('Bigger bag, smaller bill'));
    expect(band.getByText('Puppy food: 40% less per kg in 3 kg than in 400 g.')).toBeTruthy();
    expect(band.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['400 g₹500/kg', '3 kg₹300/kg']);
    expect(band.getByRole('link', { name: 'Choose a pack' }).getAttribute('href')).toBe('/p/food');
  });

  it('claims no saving when every pack costs the same a kilo', async () => {
    const even = card('even', { options: [pack('1 kg', 100), pack('2 kg', 200)] });
    await openHome([section('PACK_VALUE', { title: 'Per kilo', products: [even] })]);
    expect((await region('Per kilo')).textContent).not.toContain('less per kg');
  });

  it('hides without a product or without two packs to compare', async () => {
    await openHome([
      section('PACK_VALUE', { id: 'none', title: 'No product' }),
      section('PACK_VALUE', { id: 'one', title: 'One pack', products: [card('one', { options: [pack('1 kg', 100)] })] }),
      section('PRODUCT_SLIDER', { title: 'Gear', products: [card('gear')] }),
    ]);
    await region('Gear');
    expect(screen.queryByRole('region', { name: 'No product' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'One pack' })).toBeNull();
  });
});

describe('RANGE_SHOWCASE', () => {
  const full = sectionItem('pods', { eyebrow: 'Duncit Pet pods', title: 'Your dog has a social life now', subtitle: 'Meet pet parents near you.', link: '/pet-pods', cta_label: 'Explore Pet pods' });

  it('draws a single range as one wide band', async () => {
    await openHome([section('RANGE_SHOWCASE', { title: 'Community', items: [full] })]);
    const band = within(await region('Community'));
    expect(band.getByRole('heading', { name: 'Your dog has a social life now' })).toBeTruthy();
    expect(band.getByText('Duncit Pet pods')).toBeTruthy();
    expect(band.getByRole('link', { name: 'Explore Pet pods' }).getAttribute('href')).toBe('/pet-pods');
  });

  it('draws several as cards, each with only what it has', async () => {
    await openHome([section('RANGE_SHOWCASE', { title: 'Ranges', items: [full, sectionItem('bare', { title: 'Cats', link: '/c/cats' }), sectionItem('words', { title: 'Soon' })] })]);
    const band = within(await region('Ranges'));
    expect(band.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(band.getByRole('link', { name: 'Shop now' }).getAttribute('href')).toBe('/c/cats');
    expect(band.getAllByRole('link')).toHaveLength(2);
  });

  it('keeps a lone range without words or a link to its title', async () => {
    await openHome([section('RANGE_SHOWCASE', { title: 'Lone', items: [sectionItem('bare', { title: 'Cats' })] })]);
    expect(within(await region('Lone')).queryByRole('link')).toBeNull();
  });
});

describe('the corner words and line under a card', () => {
  it('says what it is down by and that it sells well', async () => {
    const hit = card('hit', { is_bestseller: true, short_description: '**Soft** and washable' });
    const few = card('few', { low_stock: true, lowest_price_30d: null });
    const gone = card('gone', { low_stock: true, in_stock: false, discount_pct: 0 });
    await openHome([section('PRODUCT_SLIDER', { title: 'Gear', products: [hit, few, gone] })]);
    const [first, second, third] = within(await region('Gear')).getAllByRole('article');
    expect(within(first).getByText('33% off')).toBeTruthy();
    expect(within(first).getByText('Bestseller')).toBeTruthy();
    expect(within(first).getByText('Soft and washable')).toBeTruthy();
    expect(within(second).getByText('Few left')).toBeTruthy();
    expect(within(second).queryByText(/% off/)).toBeNull();
    expect(within(third).queryByText('Few left')).toBeNull();
  });
});

describe('the header and footer around every page', () => {
  it('opens and closes the search behind the magnifier, and counts the cart', async () => {
    const lines = [cartLine('bulk', { quantity: 120 })];
    const { user } = await openStore('/contact', { EcommStoreCart: { storeCart: cartOf(lines) } });
    const [magnifier] = await screen.findAllByRole('button', { name: 'Open search' });
    await user.click(magnifier);
    expect(magnifier.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('harness{Enter}');
    await waitFor(() => expect(magnifier.getAttribute('aria-expanded')).toBe('false'));
    const carts = await screen.findAllByRole('button', { name: 'Cart, 120 items' });
    expect(carts[0].textContent).toBe('99+');
  });

  it('asks for the newsletter and lists the pages that have nowhere else to be', async () => {
    await openStore('/contact', {
      EcommStoreSettings: {
        storeSettings: { ...SETTINGS, support_email: 'care@duncit.com', footer_links: [{ label: 'Our blog', link: 'https://duncit.com/blog' }, { label: 'Dog food', link: '/c/dog-food' }] },
      },
      EcommStoreNavigation: { storeNavigation: { ...NAVIGATION, pages: [{ id: 'gifts', title: 'Gift guide', slug: 'gifts', __typename: 'StorePageLink' }] } },
    });
    expect(await region('Offers and pet-care tips, now and then')).toBeTruthy();
    const more = within(await screen.findByRole('navigation', { name: 'More from the store' }));
    expect((await more.findByTestId('footer-page-gifts')).getAttribute('href')).toBe('/pages/gifts');
    expect(more.getByRole('link', { name: 'care@duncit.com' }).getAttribute('href')).toBe('mailto:care@duncit.com');
    expect(more.getByRole('link', { name: 'Everything for Dogs' })).toBeTruthy();
    expect(more.getByRole('link', { name: 'Dog food' }).getAttribute('href')).toBe('/c/dog-food');
    expect(more.getByRole('link', { name: /Our blog/ }).getAttribute('target')).toBe('_blank');
  });
});
