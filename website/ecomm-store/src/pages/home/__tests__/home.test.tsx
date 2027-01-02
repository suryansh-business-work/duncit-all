// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { NAVIGATION, PET, SETTINGS, aisle, card, cards, petPod, searchPage, section, sectionItem } from '../../../__tests__/support/fixtures';
import { STORE_PALETTES } from '../../../theme/tokens';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import type { StoreHomeSection, StoreSearchInput } from '../../../graphql/catalog';

setUpStoreApp();

const openHome = (sections: StoreHomeSection[], answers: Answers = {}) => openStore('/', { EcommStoreHome: { storeHome: sections }, ...answers });
const region = (name: string) => screen.findByRole('region', { name });

describe('the home page', () => {
  it('names the store in its one h1', async () => {
    await openHome([]);
    expect((await screen.findAllByRole('heading', { level: 1 })).map((h) => h.textContent)).toEqual(['Duncit Pet Store']);
  });

  it('says why when its sections cannot load', async () => {
    await openHome([], { EcommStoreHome: () => { throw new Error('The home page is resting'); } });
    expect((await screen.findByRole('alert')).textContent).toContain('The home page is resting');
  });
});

describe('the phone greeting', () => {
  const greeting = (home_greeting: string) => ({ EcommStoreSettings: { storeSettings: { ...SETTINGS, home_greeting } } });

  it('is the operator’s line, and nothing while that is blank', async () => {
    const { unmount } = await openHome([], greeting('Good food for good dogs'));
    expect(await screen.findByText('Good food for good dogs')).toBeTruthy();
    unmount();
    await openHome([], greeting('   '));
    expect(screen.queryByText('Good food for good dogs')).toBeNull();
  });

  it('is the shopper’s own pet once they have told the store its name', async () => {
    await openHome([], { ...greeting('Good food for good dogs'), ...signInAs({ pet_profile: { name: 'Bruno', photo_url: 'https://img.test/bruno.jpg' } }) });
    expect(await screen.findByText(/Bruno/)).toBeTruthy();
    expect(document.querySelector('img[src="https://img.test/bruno.jpg"]')).toBeTruthy();
    expect(screen.queryByText('Good food for good dogs')).toBeNull();
  });
});

describe('HERO_SLIDER', () => {
  const slides = [
    sectionItem('one', { eyebrow: 'New here', title: 'Products we would buy', subtitle: 'Food and toys.', image_url: 'https://img.test/1.jpg', mobile_image_url: 'https://img.test/1m.jpg', cta_label: 'Shop bestsellers', link: '/shop' }),
    sectionItem('two', { image_url: 'https://img.test/2.jpg' }),
  ];

  it('shows one slide at a time and hides the other from everyone', async () => {
    const { user } = await openHome([section('HERO_SLIDER', { items: slides })]);
    const first = await screen.findByRole('group', { name: '1 of 2' });
    const second = screen.getByRole('group', { name: '2 of 2', hidden: true });
    expect(within(first).getByRole('heading', { name: 'Products we would buy' })).toBeTruthy();
    expect(within(first).getByRole('link', { name: 'Shop bestsellers' }).getAttribute('href')).toBe('/shop');
    expect(first.hasAttribute('inert')).toBe(false);
    expect(second.hasAttribute('inert')).toBe(true);

    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(second.hasAttribute('inert')).toBe(false);
    await user.click(screen.getByRole('button', { name: /slide 1/i }));
    expect(first.hasAttribute('inert')).toBe(false);
    expect(screen.getByRole('button', { name: /slide 1/i }).getAttribute('aria-current')).toBe('true');
    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(second.hasAttribute('inert')).toBe(false);
  });

  it('names every slide on its tab, and fills the line of the one showing while it moves on by itself', async () => {
    const { user } = await openHome([section('HERO_SLIDER', { items: [slides[0], sectionItem('two', { title: 'Second title' }), sectionItem('bare', { title: '' })] })]);
    const tab = async (name: string) => (await screen.findByRole('button', { name })) as HTMLElement;
    expect((await tab('New here. Show slide 1')).textContent).toBe('New here');
    expect((await tab('Second title. Show slide 2')).textContent).toBe('Second title');
    const filling = () => getComputedStyle(screen.getByTestId('hero-progress')).animation;
    expect(filling()).toContain('6000ms');
    await user.click(screen.getByRole('button', { name: /pause/i }));
    expect(filling()).toBe('');
    await user.click(await tab('Show slide 3'));
    expect(within(await tab('Show slide 3')).getByTestId('hero-progress')).toBeTruthy();
  });

  it('says what a slide’s product costs, and its picture opens it too', async () => {
    const products = [card('harness', { price: 799, mrp: 999, has_variants: true }), card('bowl', { price: 249, mrp: 0 })];
    await openHome([section('HERO_SLIDER', { products, items: [sectionItem('a', { title: 'Pulls?', link: '/p/harness', cta_label: 'See it' }), sectionItem('b', { title: 'Hungry?', link: '/p/bowl' }), sectionItem('c', { title: 'Breeds', link: '/breeds' })] })]);
    const first = await screen.findByRole('group', { name: '1 of 3' });
    expect(within(first).getByRole('link', { name: 'See it · from ₹799' }).getAttribute('href')).toBe('/p/harness');
    expect(within(first).getAllByRole('link')).toHaveLength(1);
    expect(first.querySelector('img')?.closest('a')?.getAttribute('href')).toBe('/p/harness');
    const second = screen.getByRole('group', { name: '2 of 3', hidden: true });
    // No words of its own: the button is worded for it, so the price is still said.
    expect(within(second).getByRole('link', { name: 'Shop now · ₹249', hidden: true }).getAttribute('href')).toBe('/p/bowl');
    expect(screen.getByRole('group', { name: '3 of 3', hidden: true }).textContent).toBe('Breeds');
  });

  it('does not open a slide the mouse only swiped', async () => {
    await openHome([section('HERO_SLIDER', { items: [sectionItem('a', { title: 'One', link: '/breeds' }), sectionItem('b', { title: 'Two', link: '/deals' })] })]);
    const first = await screen.findByRole('group', { name: '1 of 2' });
    const link = first.querySelector('img')?.closest('a') as HTMLElement;
    fireEvent.pointerDown(link, { clientX: 200, clientY: 0 });
    fireEvent.pointerUp(link, { clientX: 80, clientY: 0 });
    expect(fireEvent.click(link)).toBe(false);
    expect(first.hasAttribute('inert')).toBe(true);
    expect(globalThis.location.pathname).not.toBe('/breeds');
  });

  it('can be stopped and started again', async () => {
    const { user } = await openHome([section('HERO_SLIDER', { title: 'Featured', items: slides })]);
    await user.click(await screen.findByRole('button', { name: /pause/i }));
    await user.click(screen.getByRole('button', { name: /play/i }));
    expect(screen.getByRole('button', { name: /pause/i })).toBeTruthy();
  });

  it('gives a phone the slide’s own picture, or the wide one when it has none', async () => {
    await openHome([section('HERO_SLIDER', { items: slides })]);
    const first = await screen.findByRole('group', { name: '1 of 2' });
    // One picture is fetched: the phone's own is offered to a narrow window, the wide one to the rest.
    expect(first.querySelector('source')?.getAttribute('srcset')).toBe('https://img.test/1m.jpg');
    expect([...first.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(['https://img.test/1.jpg']);
    const second = screen.getByRole('group', { name: '2 of 2', hidden: true });
    expect(second.querySelector('source')).toBeNull();
    expect([...second.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(['https://img.test/2.jpg']);
  });

  it('keeps dark words on a light picture in the dark look, and light ones where there is no picture', async () => {
    localStorage.setItem('ecomm_preferences', JSON.stringify({ color: 'dark' }));
    await openHome([section('HERO_SLIDER', { items: [slides[0], sectionItem('plain', { title: 'Words alone' })] })]);
    const inkOf = (slide: HTMLElement) => getComputedStyle(slide.firstElementChild as HTMLElement).getPropertyValue('--store-ink');
    expect(inkOf(await screen.findByRole('group', { name: '1 of 2' }))).toBe(STORE_PALETTES.light.ink);
    expect(inkOf(screen.getByRole('group', { name: '2 of 2', hidden: true }))).not.toBe(STORE_PALETTES.light.ink);
  });

  it('has no controls for a single slide, and nothing at all without slides', async () => {
    const { unmount } = await openHome([section('HERO_SLIDER', { items: [slides[0]] })]);
    expect(await screen.findByRole('group', { name: '1 of 1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /next/i })).toBeNull();
    unmount();
    await openHome([section('HERO_SLIDER', { title: 'Empty hero' })]);
    expect(screen.queryByRole('region', { name: 'Empty hero' })).toBeNull();
  });

  it('follows a sideways swipe but not a tap', async () => {
    await openHome([section('HERO_SLIDER', { items: slides })]);
    const first = await screen.findByRole('group', { name: '1 of 2' });
    const track = first.parentElement as HTMLElement;
    const drag = (from: number, to: number) => {
      fireEvent.pointerDown(track, { clientX: from, clientY: 0 });
      fireEvent.pointerUp(track, { clientX: to, clientY: 0 });
    };
    drag(200, 195);
    expect(first.hasAttribute('inert')).toBe(false);
    drag(200, 80);
    expect(first.hasAttribute('inert')).toBe(true);
    drag(80, 200);
    expect(first.hasAttribute('inert')).toBe(false);
    fireEvent.pointerDown(track, { clientX: 200, clientY: 0 });
    fireEvent.pointerCancel(track);
    fireEvent.pointerUp(track, { clientX: 80, clientY: 0 });
    expect(first.hasAttribute('inert')).toBe(false);
  });
});

describe('PET_TYPES', () => {
  it('shows each pet with its aisles, without saying the pet twice', async () => {
    const cat = { ...PET, id: 'pet-cats', name: 'Cats', slug: 'cats', image_url: '', icon_url: 'https://img.test/cat-icon.png' };
    await openHome([section('PET_TYPES', { title: 'Shop for your dog', pet_types: [PET, cat] })], {
      EcommStoreNavigation: { storeNavigation: { ...NAVIGATION, pet_types: [PET, cat], categories: [aisle('dog-food', 'Dog foods'), aisle('treats', 'Treats'), aisle('gear', 'Leads and gear')] } },
    });
    const shelf = await region('Shop for your dog');
    const aisles = await within(shelf).findByRole('navigation', { name: 'Dogs' });
    expect(within(aisles).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Foods', '/c/dog-food'], ['Treats', '/c/treats'], ['Leads and gear', '/c/gear']]);
    expect(within(shelf).getByRole('link', { name: 'Cats' }).getAttribute('href')).toBe('/pet/cats');
    expect(within(shelf).queryByRole('navigation', { name: 'Cats' })).toBeNull();
    expect(shelf.querySelector('img[src="https://img.test/cat-icon.png"]')).toBeTruthy();
  });

  it('shows the operator’s own tiles instead when there are some', async () => {
    await openHome([
      section('PET_TYPES', {
        pet_types: [PET],
        items: [sectionItem('a', { title: 'Good dogs', subtitle: 'All sizes', link: '/pet/dogs' }), sectionItem('b', { title: 'Everything' })],
      }),
    ]);
    const shelf = await region('Shop by pet');
    expect(await within(shelf).findByRole('navigation', { name: 'Good dogs' })).toBeTruthy();
    expect(within(shelf).getByText('All sizes')).toBeTruthy();
    expect(within(shelf).getByRole('link', { name: 'Everything' }).getAttribute('href')).toBe('/shop');
    expect(within(shelf).queryByRole('link', { name: 'Dogs' })).toBeNull();
  });

  it('draws nothing without a pet', async () => {
    await openHome([section('PET_TYPES', { title: 'No pets' })]);
    expect(screen.queryByRole('region', { name: 'No pets' })).toBeNull();
  });
});

describe('product rails', () => {
  const collection = { id: 'c', name: 'Winter', slug: 'winter', __typename: 'StoreCollection' };
  const viewAll = async (name: string) => within(await region(name)).getByRole('link', { name: `View all ${name}` }).getAttribute('href');

  it('lead to where their products came from', async () => {
    await openHome([
      section('PRODUCT_SLIDER', { id: 's1', title: 'From a collection', collection, products: cards(1, 'a') }),
      section('PRODUCT_SLIDER', { id: 's2', title: 'From an aisle', categories: [{ id: 'g', name: 'Gear', slug: 'gear', image_url: '' }], products: cards(1, 'b') }),
      section('PRODUCT_SLIDER', { id: 's3', products: cards(1, 'c') }),
      section('COLLECTION_CAROUSEL', { id: 's4', collection, products: cards(14, 'd') }),
      section('COLLECTION_CAROUSEL', { id: 's5', title: 'Loose picks', products: cards(1, 'e') }),
      section('COLLECTION_CAROUSEL', { id: 's6', products: cards(1, 'f') }),
    ]);
    expect(await viewAll('From a collection')).toBe('/collections/winter');
    expect(await viewAll('From an aisle')).toBe('/c/gear');
    expect(await viewAll('Picked for you')).toBe('/shop');
    expect(await viewAll('Winter')).toBe('/collections/winter');
    expect(within(await region('Winter')).getAllByRole('article')).toHaveLength(12);
    expect(await viewAll('Loose picks')).toBe('/shop');
  });

  it('leave no empty band behind', async () => {
    await openHome([section('PRODUCT_SLIDER', { title: 'Empty rail' }), section('COLLECTION_CAROUSEL', { title: 'Empty collection' }), section('CATEGORY_ICONS', { title: 'Empty icons' }), section('CATEGORY_GRID', { title: 'Empty grid' }), section('BRANDS', { title: 'Empty brands' }), section('RANGE_SHOWCASE', { title: 'Empty range' }), section('PROMO_BANNERS', { title: 'Empty promos' }), section('PAGE_INTRO'), section('COMBOS', { title: 'Empty combos' }), section('BREEDS', { title: 'Empty breeds' }), section('PET_PODS', { title: 'Last band' })], { EcommStorePetPods: { storePetPods: [petPod('walk')] } });
    expect(await screen.findByRole('heading', { name: 'Last band' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /^Empty/ })).toBeNull();
  });

  it('scroll by their arrows, which stop at either end', async () => {
    const size = { scrollWidth: 2000, clientWidth: 1000 };
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => size.scrollWidth);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.clientWidth);
    const scrollBy = vi.fn(function scroll(this: HTMLElement, options: ScrollToOptions) {
      this.scrollLeft += options.left ?? 0;
      fireEvent.scroll(this);
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollBy', { configurable: true, value: scrollBy });
    const { user } = await openHome([section('PRODUCT_SLIDER', { title: 'Bestsellers', products: cards(8) })]);
    const rail = await region('Bestsellers');
    const [back, on] = await waitFor(() => within(rail).getAllByRole('button', { name: /Bestsellers/ }) as HTMLButtonElement[]);
    expect([back.disabled, on.disabled]).toEqual([true, false]);
    await user.click(on);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 850, behavior: 'smooth' });
    expect(back.disabled).toBe(false);
    await user.click(on);
    expect(on.disabled).toBe(true);
    await user.click(back);
    expect(on.disabled).toBe(false);
  });

  it('jump instead of gliding for someone who asked for less motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(2000);
    const scrollBy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollBy', { configurable: true, value: scrollBy });
    const { user } = await openHome([section('PRODUCT_SLIDER', { title: 'Bestsellers', products: cards(8) })]);
    await user.click(within(await region('Bestsellers')).getByRole('button', { name: /forward/i }));
    expect(scrollBy.mock.calls[0][0].behavior).toBe('auto');
  });
});

describe('PRODUCT_FEATURE', () => {
  const puppy = card('puppy', { title: 'Puppy food', price: 275 });

  it('puts one product in the spotlight, with its own price and up to four facts', async () => {
    const facts = ['30%', '39', '1 kg', 'Zero', 'Fifth'].map((title, i) => sectionItem(`f${i}`, { title, subtitle: `fact ${i}` }));
    await openHome([section('PRODUCT_FEATURE', { title: 'Real chicken first', subtitle: 'Then egg and milk.', products: [puppy, card('other')], items: facts })]);
    const band = await region('Real chicken first');
    expect(within(band).getByText('₹275')).toBeTruthy();
    expect(within(band).getByText('Then egg and milk.')).toBeTruthy();
    expect(within(band).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['30%fact 0', '39fact 1', '1 kgfact 2', 'Zerofact 3']);
    expect(within(band).getByRole('link', { name: 'See the product' }).getAttribute('href')).toBe('/p/puppy');
  });

  it('goes by the product’s name when the operator wrote none, and hides once the product is gone', async () => {
    const { unmount } = await openHome([section('PRODUCT_FEATURE', { products: [{ ...puppy, has_variants: true }] })]);
    expect(within(await region('Puppy food')).queryByRole('list')).toBeNull();
    expect(screen.getByText('From ₹275')).toBeTruthy();
    unmount();
    await openHome([section('PRODUCT_FEATURE', { title: 'Gone product' })]);
    expect(screen.queryByRole('region', { name: 'Gone product' })).toBeNull();
  });
});

describe('PET_PODS', () => {
  it('lists the next three pods with a way to book each and to see them all', async () => {
    const { asked } = await openHome([section('PET_PODS', { title: 'Meet other dogs', subtitle: 'Small walks.' })], {
      EcommStorePetPods: { storePetPods: [petPod('walk'), petPod('groom', { price: 0, ends_at: null }), petPod('full', { sold_out: true })] },
    });
    const band = await region('Meet other dogs');
    expect(asked('EcommStorePetPods')).toEqual([{ limit: 3 }]);
    expect(within(band).getByText('Small walks.')).toBeTruthy();
    expect(within(band).getByRole('link', { name: /see all/i }).getAttribute('href')).toBe('/pet-pods');
    const [walk, groom, full] = within(band).getAllByRole('article');
    expect(walk.textContent).toContain('₹746');
    // The time's format arrives with the settings, sometimes after the pods.
    await waitFor(() => expect(walk.textContent).toContain('04:00 PM to 05:00 PM'));
    expect(within(walk).getByRole('link').getAttribute('href')).toMatch(/\/club\/pawfect\/pod\/walk$/);
    expect(within(walk).getByText('Pod walk').tagName).toBe('H3');
    expect(walk.textContent).not.toContain('Bring your dog.');
    expect(groom.textContent).toContain('Free');
    expect(groom.textContent).not.toContain(' to ');
    expect(full.textContent).toContain('Sold out');
  });

  it('is titled by the store itself when the operator left it blank', async () => {
    await openHome([section('PET_PODS')], { EcommStorePetPods: { storePetPods: [petPod('walk')] } });
    expect(await region('Pet pods')).toBeTruthy();
  });

  it('hides while no pod is coming up or the list cannot load', async () => {
    const { unmount, asked } = await openHome([section('PET_PODS', { title: 'No pods' })], { EcommStorePetPods: { storePetPods: [] } });
    await waitFor(() => expect(asked('EcommStorePetPods')).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'No pods' })).toBeNull();
    unmount();
    const failed = await openHome([section('PET_PODS', { title: 'No pods' })], { EcommStorePetPods: () => { throw new Error('down'); } });
    await waitFor(() => expect(failed.asked('EcommStorePetPods')).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'No pods' })).toBeNull();
  });
});

describe('PROMO_BANNERS', () => {
  it('links each photo by its words, and names the ones that have none', async () => {
    await openHome([
      section('PROMO_BANNERS', {
        title: 'Cosy days',
        items: [
          sectionItem('a', { title: 'Raincoat', subtitle: '₹649', link: '/p/raincoat' }),
          sectionItem('b', { eyebrow: 'New', cta_label: 'See the bed', link: 'https://example.com/bed' }),
          sectionItem('c'),
        ],
      }),
    ]);
    const band = await region('Cosy days');
    expect(within(band).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/p/raincoat', 'https://example.com/bed', '/shop']);
    expect(within(band).getByRole('link', { name: /Raincoat.*₹649/ })).toBeTruthy();
    expect(within(band).getByRole('link', { name: /See the bed/ })).toBeTruthy();
    expect(within(band).getAllByRole('link')[2].getAttribute('aria-label')).toBeTruthy();
  });

  it('fills a product’s photo, name and price in where the operator left them blank', async () => {
    await openHome([
      section('PROMO_BANNERS', {
        title: 'Cosy days',
        products: [card('raincoat', { title: 'Dog raincoat', price: 649 })],
        items: [sectionItem('a', { link: '/p/raincoat' }), sectionItem('b', { title: 'Stay dry', subtitle: 'From today', image_url: 'https://img.test/own.jpg', link: '/p/raincoat' })],
      }),
    ]);
    const [filled, own] = within(await region('Cosy days')).getAllByRole('link');
    expect(filled.textContent).toBe('Dog raincoat₹649');
    expect(filled.querySelector('img')?.getAttribute('src')).toBe('https://img.test/raincoat.jpg');
    expect(own.textContent).toBe('Stay dryFrom today');
    expect(own.querySelector('img')?.getAttribute('src')).toBe('https://img.test/own.jpg');
  });

  it('prints the product’s price today where the operator’s line asks for it', async () => {
    await openHome([
      section('PROMO_BANNERS', {
        title: 'Cosy days',
        products: [card('raincoat', { price: 649 })],
        items: [sectionItem('a', { title: 'For the walk', subtitle: 'Raincoat {price}', link: '/p/raincoat' })],
      }),
    ]);
    expect(within(await region('Cosy days')).getByRole('link').textContent).toBe('For the walkRaincoat ₹649');
  });

  it('may stand without a title', async () => {
    await openHome([section('PROMO_BANNERS', { items: [sectionItem('a', { title: 'Raincoat', link: '/p/raincoat' })] }), section('RANGE_SHOWCASE', { items: [sectionItem('r', { title: 'Beds' })] })]);
    expect(await screen.findByRole('link', { name: 'Raincoat' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Beds' })).toBeTruthy();
  });
});

describe('the other bands', () => {
  it('draw categories, brands, ranges and headings from the operator’s words', async () => {
    const category = { id: 'gear', name: 'Gear', slug: 'gear', image_url: '' };
    const brand = { id: 'b', name: 'Duncit', slug: 'duncit', logo_url: '', tagline: '' };
    await openHome([
      section('CATEGORY_ICONS', { title: 'Icons', categories: [category] }),
      section('CATEGORY_GRID', { categories: [category] }),
      section('BRANDS', { brands: [brand] }),
      section('RANGE_SHOWCASE', {
        title: 'Our range',
        items: [sectionItem('r1', { eyebrow: 'Beds', title: 'Sleep well', subtitle: 'Soft ones', link: '/c/beds' }), sectionItem('r2', { title: 'Walks', cta_label: 'Go', link: 'https://example.com' })],
      }),
      section('PAGE_INTRO', { title: 'Hello', subtitle: 'A small shop', items: [sectionItem('i', { eyebrow: 'Since 2025', image_url: 'https://img.test/i.jpg', cta_label: 'Read', link: '/pages/about' })] }),
      section('NEWSLETTER'),
    ]);
    expect(within(await region('Icons')).getByRole('link', { name: 'Gear' }).getAttribute('href')).toBe('/c/gear');
    expect(within(await region('Shop by category')).getByRole('link', { name: 'Gear' })).toBeTruthy();
    expect(within(await region('Top brands')).getByRole('link', { name: 'Duncit' }).getAttribute('href')).toBe('/brand/duncit');
    const range = await region('Our range');
    expect(within(range).getByRole('link', { name: 'Shop now' }).getAttribute('href')).toBe('/c/beds');
    expect(within(range).getByRole('link', { name: /Go/ }).getAttribute('target')).toBe('_blank');
    const intro = await region('Hello');
    expect(within(intro).getByText('Since 2025')).toBeTruthy();
    expect(within(intro).getByRole('link', { name: 'Read' })).toBeTruthy();
  });

  it('draw a flash sale with its own tabs, and an unknown kind not at all', async () => {
    const { asked, user } = await openHome(
      [section('FLASH_SALE', { title: 'Weekend sale', ends_at: '2099-01-01T00:00:00.000Z', discount_tiers: [10, 20], collection: { id: 'c', name: 'Winter', slug: 'winter' } }), section('SOMETHING_NEWER' as never, { title: 'From a later release' })],
      { EcommStoreSearch: { storeSearch: searchPage(cards(2, 'sale')) } },
    );
    const sale = await region('Weekend sale');
    expect(await within(sale).findAllByRole('article')).toHaveLength(2);
    expect(asked('EcommStoreSearch')[0]).toMatchObject({ input: { flash_sale: 'section-FLASH_SALE', collection: 'winter' } });
    expect((asked('EcommStoreSearch')[0].input as Record<string, unknown>).min_discount_pct).toBeUndefined();
    await user.click(within(sale).getByRole('button', { name: /20%/ }));
    await waitFor(() => expect(asked('EcommStoreSearch').at(-1)).toMatchObject({ input: { min_discount_pct: 20, collection: 'winter' } }));
    await user.click(within(sale).getByRole('button', { name: /20%/ }));
    expect(within(sale).getByRole('button', { name: /20%/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('From a later release')).toBeNull();
  });

  it('hides a flash sale with nothing in it, or whose time is up, and keeps one whose step is empty', async () => {
    const sale = (over = {}) => section('FLASH_SALE', { discount_tiers: [20], ...over });
    const { asked, unmount } = await openHome([sale()], { EcommStoreSearch: { storeSearch: searchPage([]) } });
    await waitFor(() => expect(asked('EcommStoreSearch')).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'Flash Sale!' })).toBeNull();
    unmount();
    const ended = await openHome([sale({ ends_at: '2020-01-01T00:00:00.000Z' })], { EcommStoreSearch: { storeSearch: searchPage(cards(1)) } });
    expect(ended.asked('EcommStoreSearch')).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'Flash Sale!' })).toBeNull();
    ended.unmount();
    const stepped = await openHome([sale()], { EcommStoreSearch: ({ input }: { input: StoreSearchInput }) => ({ storeSearch: searchPage(input.min_discount_pct ? [] : cards(1)) }) });
    await stepped.user.click(await screen.findByRole('button', { name: '20%' }));
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
    expect(await region('Flash Sale!')).toBeTruthy();
  });
});
