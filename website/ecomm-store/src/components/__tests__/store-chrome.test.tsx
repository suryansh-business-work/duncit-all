// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';

import { NAVIGATION, PET, SETTINGS, aisle, card, cartLine, cartOf, searchPage } from '../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../__tests__/support/store-app';
import { STORE_PALETTES } from '../../theme/tokens';

setUpStoreApp();

const withSettings = (over: Partial<typeof SETTINGS>): Answers => ({ EcommStoreSettings: { storeSettings: { ...SETTINGS, ...over } } });
const withNavigation = (over: Record<string, unknown>): Answers => ({ EcommStoreNavigation: { storeNavigation: { ...NAVIGATION, ...over } } });
const navRow = () => screen.findByRole('navigation', { name: 'Shop menu' });
const footer = () => within(screen.getByRole('contentinfo'));

describe('the announcement bar', () => {
  it('is the operator’s line on every page, with its link when it has one', async () => {
    const { unmount } = await openStore('/contact');
    expect((await screen.findAllByTestId('announcement-bar'))[0].textContent).toBe('Free delivery on orders above ₹499');
    unmount();
    await openStore('/contact', withSettings({ announcement_link: '/deals' }));
    await waitFor(() => expect(within(screen.getAllByTestId('announcement-bar')[0]).getByRole('link').getAttribute('href')).toBe('/deals'));
  });

  it('goes away when it is switched off', async () => {
    await openStore('/contact', withSettings({ announcement_enabled: false, store_name: 'Quiet store' }));
    await screen.findAllByRole('link', { name: 'Quiet store home' });
    expect(screen.queryByTestId('announcement-bar')).toBeNull();
  });
});

describe('the menu row', () => {
  it('starts with a menu per pet, then combos, breeds, pet pods, about and deals, and marks the page it is on', async () => {
    await openStore('/deals', { EcommStoreHome: { storeHome: [] }, EcommStorePageSections: { storePageSections: [] }, EcommStoreSearch: { storeSearch: searchPage([]) } });
    const row = await navRow();
    expect((await within(row).findByRole('button', { name: 'Dogs' })).getAttribute('aria-expanded')).toBe('false');
    expect(within(row).getAllByRole('link').map((a) => a.textContent)).toEqual(['Combos', 'Breeds', 'Pet pods', 'About us', 'Deals']);
    expect(within(row).getByRole('link', { name: 'Deals' }).getAttribute('aria-current')).toBe('page');
    expect(within(row).getByRole('link', { name: 'Breeds' }).getAttribute('aria-current')).toBeNull();
  });

  it('lists the aisles of a store that sells for no pet in particular', async () => {
    await openStore('/contact', withNavigation({ pet_types: [] }));
    const row = await navRow();
    expect(await within(row).findByRole('link', { name: 'Dog food' })).toBeTruthy();
    expect(within(row).queryByRole('button')).toBeNull();
  });

  it('is the operator’s own links once there are any', async () => {
    await openStore('/contact', withSettings({ nav_links: [{ label: 'Food', link: '/c/dog-food' }, { label: 'Our blog', link: 'https://duncit.com/blog' }] }));
    const row = await navRow();
    const blog = await within(row).findByRole('link', { name: /Our blog/ });
    expect(blog.getAttribute('target')).toBe('_blank');
    expect(blog.textContent).toContain('opens in a new tab');
    expect(within(row).getByRole('link', { name: 'Food' }).getAttribute('target')).toBeNull();
    expect(within(row).queryByRole('link', { name: 'Deals' })).toBeNull();
  });

});

describe('a pet’s menu', () => {
  const CAT = { ...PET, id: 'pet-cats', name: 'Cats', slug: 'cats', image_url: '' };
  const FULL = {
    pet_types: [PET, CAT],
    categories: [{ ...aisle('dog-food', 'Dog food', [aisle('wet', 'Wet food')]), image_url: 'https://img.test/food.jpg' }],
    collections: [{ id: 'winter', name: 'Winter', slug: 'winter', image_url: '', __typename: 'StoreCollectionLink' }],
    pet_menus: [
      {
        pet_type_id: PET.id,
        breed_facet: 'breed',
        groups: [{ name: 'Age', facet: 'age', options: [{ label: 'Puppy', slug: 'puppy', __typename: 'StoreFacetOptionCount' }], __typename: 'StoreMenuGroup' }],
        breeds: [{ id: 'pug', name: 'Pug', slug: 'pug', image_url: 'https://img.test/pug.jpg', __typename: 'StoreMenuBreed' }],
        __typename: 'StorePetMenu',
      },
    ],
  };
  const button = (name: string) => within(screen.getByRole('navigation', { name: 'Shop menu' })).getByRole('button', { name });
  const open = async () => {
    const store = await openStore('/contact', withNavigation(FULL));
    await within(await navRow()).findByRole('button', { name: 'Cats' });
    return store;
  };
  const hrefs = () => within(screen.getByTestId('pet-menu-panel')).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);

  it('holds the pet’s aisles, filters, collections and breeds, and closes as one is opened', async () => {
    const { user, at } = await open();
    await user.click(button('Dogs'));
    expect(button('Dogs').getAttribute('aria-expanded')).toBe('true');
    expect(hrefs()).toEqual([
      ['Everything for Dogs', '/pet/dogs'],
      ['Dog food', '/c/dog-food'],
      ['Wet food', '/c/wet'],
      ['Puppy', '/pet/dogs?f_age=puppy'],
      ['Winter', '/collections/winter'],
      ['Pug', '/pet/dogs?f_breed=pug'],
      ['All breeds', '/breeds'],
    ]);
    await user.click(within(screen.getByTestId('pet-menu-panel')).getByRole('link', { name: 'Wet food' }));
    expect(at()).toBe('/c/wet');
    expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
  });

  it('leaves out the collections while there are none', async () => {
    const { user } = await openStore('/contact');
    await user.click(await within(await navRow()).findByRole('button', { name: 'Dogs' }));
    expect(screen.getByTestId('pet-menu-panel')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Collections' })).toBeNull();
  });

  it('opens and closes from the keyboard, giving the focus back', async () => {
    const { user } = await open();
    button('Cats').focus();
    await user.keyboard('{Escape}');
    await user.keyboard('{Enter}');
    // Nothing is known of cats beside their page and the collections.
    expect(hrefs()).toEqual([['Everything for Cats', '/pet/cats'], ['Winter', '/collections/winter']]);
    await user.keyboard('{Enter}');
    expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
    await user.keyboard('{Enter}');
    await user.tab();
    await user.keyboard('a{Escape}');
    expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
    expect(document.activeElement).toBe(button('Cats'));
    await user.keyboard('{Enter}');
    act(() => screen.getByRole('contentinfo').querySelector('a')?.focus());
    expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
  });

  it('opens under a resting mouse and closes once it has left, but not for a finger', async () => {
    const { user } = await open();
    const region = button('Dogs').parentElement as HTMLElement;
    vi.useFakeTimers();
    try {
      fireEvent.pointerEnter(button('Dogs'), { pointerType: 'touch' });
      act(() => vi.advanceTimersByTime(500));
      expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
      fireEvent.pointerEnter(button('Dogs'), { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(500));
      expect(screen.getByRole('region', { name: 'Dogs' })).toBeTruthy();
      fireEvent.pointerLeave(region, { pointerType: 'touch' });
      act(() => vi.advanceTimersByTime(500));
      expect(screen.queryByTestId('pet-menu-panel')).not.toBeNull();
      fireEvent.pointerLeave(region, { pointerType: 'mouse' });
      fireEvent.pointerEnter(region, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(500));
      expect(screen.queryByTestId('pet-menu-panel')).not.toBeNull();
      fireEvent.pointerLeave(region, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(500));
      expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
    await user.click(button('Dogs'));
    await user.click(document.body);
    expect(screen.queryByTestId('pet-menu-panel')).toBeNull();
  });

  it('is in the phone’s menu too, under each pet', async () => {
    const { user, at } = await open();
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const pets = within(await screen.findByTestId('mobile-menu-pets'));
    await user.click(pets.getByRole('button', { name: 'Dogs' }));
    await user.click(pets.getByRole('link', { name: 'Pug' }));
    expect(at()).toBe('/pet/dogs?f_breed=pug');
  });
});

describe('the header', () => {
  it('opens the pincode, sign-in and cart from its buttons', async () => {
    const { user } = await openStore('/contact');
    const press = async (button: HTMLElement) => {
      await user.click(button);
      expect(await screen.findByRole('dialog')).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await press(screen.getByTestId('header-sign-in'));
    await press(screen.getByTestId('header-cart'));
    await press(screen.getAllByRole('button', { name: 'Deliver to Set pincode, change pincode' })[0]);
    await press(screen.getByRole('button', { name: 'Open menu' }));
  });

  it('counts what is in the cart and on the wishlist', async () => {
    await openStore('/contact', { EcommStoreCart: { storeCart: cartOf([cartLine('bed', { quantity: 3 })]) }, EcommStoreWishlistIds: { storeWishlistIds: ['bed'] } });
    await waitFor(() => expect(screen.getByTestId('header-cart').getAttribute('aria-label')).toBe('Cart, 3 items'));
    expect(within(screen.getByTestId('header-cart')).getByText('3')).toBeTruthy();
    expect(screen.getByTestId('header-wishlist').getAttribute('aria-label')).toBe('Wishlist, 1 saved product');
    expect(screen.getAllByRole('button', { name: 'Cart, 3 items' })).toHaveLength(2);
  });

  it('leads to the account once signed in, and remembers the pincode', async () => {
    localStorage.setItem('ecomm_pincode', '226010');
    await openStore('/contact', signInAs());
    expect(await screen.findByRole('button', { name: 'Account menu' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Deliver to 226010, change pincode' })).toHaveLength(2);
  });

  it('opens the phone’s cart and sign-in from the top bar', async () => {
    const { user } = await openStore('/contact');
    await user.click(screen.getAllByRole('button', { name: 'Cart, 0 items' })[1]);
    expect(await screen.findByRole('dialog', { name: 'Your cart' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getAllByRole('button', { name: 'Sign in' })[1]);
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('shows the bundled mark while the store’s own logo cannot load', async () => {
    await openStore('/contact');
    const logo = (await screen.findAllByRole('img', { name: 'Duncit Pet Store' }))[0];
    expect(logo.getAttribute('src')).toBe('https://img.test/logo.svg');
    fireEvent.error(logo);
    expect(logo.getAttribute('src')).not.toBe('https://img.test/logo.svg');
  });
});

describe('the search box', () => {
  const found = { storeSuggest: { products: [card('bed', { title: 'Cosy bed' })], categories: [{ id: 'beds', name: 'Beds', slug: 'beds', __typename: 'StoreRef' }], brands: [{ id: 'b', name: 'Bedly', slug: 'bedly', logo_url: '', __typename: 'StoreBrandInfo' }], __typename: 'StoreSuggest' } };

  it('suggests products, aisles and brands, and searches on Enter', async () => {
    const { user, at } = await openStore('/contact', { EcommStoreSuggest: found, EcommStoreSearch: { storeSearch: searchPage([]) } });
    const box = screen.getAllByRole('combobox', { name: /search/i })[0];
    await user.type(box, 'bed');
    expect((await screen.findByRole('option', { name: 'Beds' })).textContent).toBe('Beds');
    expect(screen.getAllByRole('option')).toHaveLength(4);
    await user.click(screen.getAllByTestId('search-submit')[0]);
    await waitFor(() => expect(at()).toBe('/search?q=bed'));
    expect((box as HTMLInputElement).value).toBe('');
  });

  it('goes straight to a picked suggestion, and nowhere on an empty search', async () => {
    const { user, at } = await openStore('/contact', { EcommStoreSuggest: found });
    await user.click(screen.getAllByTestId('search-submit')[0]);
    expect(at()).toBe('/contact');
    await user.type(screen.getAllByRole('combobox', { name: /search/i })[0], 'bed');
    await user.click(await screen.findByRole('option', { name: 'Cosy bed' }));
    expect(at()).toBe('/p/bed');
  });
});

describe('the footer', () => {
  it('sets the tagline a sentence to a line, or shows the logo without one', async () => {
    const { unmount } = await openStore('/contact');
    await waitFor(() => expect(footer().getByText('Happy tails.')).toBeTruthy());
    expect(footer().getByText('Happier days.')).toBeTruthy();
    unmount();
    await openStore('/contact', withSettings({ tagline: ' ' }));
    await waitFor(() => expect(footer().getByRole('img', { name: 'Duncit Pet Store' })).toBeTruthy());
  });

  it('carries the operator’s contacts, socials, pages, links and payment marks', async () => {
    await openStore('/contact', {
      ...withSettings({
        support_email: 'care@duncit.com',
        support_phone: '+919000000000',
        social_links: [{ label: 'Instagram', url: 'https://instagram.com/duncit_app' }, { label: 'Our forum', url: 'https://forum.test' }],
        footer_links: [{ label: 'Gift cards', link: '/pages/gifts' }, { label: 'Blog', link: 'https://duncit.com/blog' }],
        payment_badges: [{ label: 'UPI', image_url: 'https://img.test/upi.svg' }, { label: 'No mark', image_url: '' }],
      }),
      ...withNavigation({ pages: [{ id: 'size-guide', title: 'Size guide', slug: 'size-guide', __typename: 'StorePageLink' }] }),
    });
    const about = within(await footer().findByRole('navigation', { name: 'More from the store' }));
    expect((await about.findByRole('link', { name: 'care@duncit.com' })).getAttribute('href')).toBe('mailto:care@duncit.com');
    // Reached by email and tickets: a number left in the settings is not printed.
    expect(about.queryByText('+919000000000')).toBeNull();
    const duncit = within(footer().getByRole('region', { name: 'Duncit' }));
    expect(duncit.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Pet pods', '/pet-pods'], ['Breeds', '/breeds'], ['Pet care blog', '/blog'], ['My account', '/account']]);
    const social = within(footer().getByRole('list', { name: 'Follow us' }));
    expect(social.getAllByRole('link').map((a) => [a.getAttribute('aria-label'), a.querySelector('svg')?.getAttribute('data-testid')])).toEqual([['Follow us on Instagram', 'InstagramIcon'], ['Follow us on Our forum', 'PublicRoundedIcon']]);
    expect(about.getByRole('link', { name: 'Everything for Dogs' })).toBeTruthy();
    expect(about.getByRole('link', { name: 'Combos' }).getAttribute('href')).toBe('/combos');
    expect(about.getByRole('link', { name: 'Gift cards' }).getAttribute('href')).toBe('/pages/gifts');
    expect(about.getByRole('link', { name: /Blog/ }).textContent).toContain('opens in a new tab');
    expect((await footer().findByTestId('footer-page-size-guide')).getAttribute('href')).toBe('/pages/size-guide');
    expect(within(footer().getByRole('region', { name: 'Shop' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Dog food', 'Dog accessories', 'Deals & combos']);
    expect(within(footer().getByRole('region', { name: 'Help' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Track an order', 'Returns & refunds', 'Shipping policy', 'Contact us']);
    expect(footer().getByRole('img', { name: 'UPI' })).toBeTruthy();
    expect(footer().queryByRole('img', { name: 'No mark' })).toBeNull();
  });

  it('opens the accessibility preferences', async () => {
    const { user } = await openStore('/contact');
    await user.click(screen.getByTestId('footer-accessibility'));
    expect(await screen.findByRole('dialog', { name: 'Display & accessibility' })).toBeTruthy();
  });
});

describe('the newsletter', () => {
  const signUp = async (answer: unknown, answers: Answers = {}) => {
    const store = await openStore('/contact', { EcommStoreSubscribeNewsletter: answer, ...answers });
    const form = within(await footer().findByRole('region', { name: 'Offers and pet-care tips, now and then' }));
    return { ...store, form };
  };

  it('asks for the human check only once an address is being typed', async () => {
    const { user, form, asked } = await signUp({ subscribeNewsletter: { ok: true, message: 'Welcome!', __typename: 'NewsletterResult' } });
    expect(form.getAllByRole('textbox')).toHaveLength(1);
    await user.type(form.getByRole('textbox', { name: 'Email address' }), 'asha@example.com');
    const code = form.getAllByRole('textbox').at(-1) as HTMLElement;
    expect(form.getAllByRole('textbox')).toHaveLength(2);
    await user.click(form.getByRole('button', { name: 'Subscribe' }));
    expect(asked('EcommStoreSubscribeNewsletter')).toHaveLength(0);
    await user.type(code, 'AB12C');
    await user.click(form.getByRole('button', { name: 'Subscribe' }));
    expect(await form.findByText('Welcome!')).toBeTruthy();
    expect(asked('EcommStoreSubscribeNewsletter')[0]).toMatchObject({ input: { email: 'asha@example.com', source: 'ECOMM_STORE', captcha_answer: 'AB12C' } });
    expect(form.getAllByRole('textbox')).toHaveLength(1);
  });

  it('trusts a signed-in shopper, and repeats the server’s answer when it is no', async () => {
    const no = { subscribeNewsletter: { ok: false, message: 'Already on the list', __typename: 'NewsletterResult' } };
    const { user, form, asked, unmount } = await signUp(no, signInAs());
    await screen.findByRole('button', { name: 'Account menu' });
    await user.type(form.getByRole('textbox', { name: 'Email address' }), 'asha@example.com');
    expect(form.getAllByRole('textbox')).toHaveLength(1);
    await user.click(form.getByRole('button', { name: 'Subscribe' }));
    expect(await form.findByText('Already on the list')).toBeTruthy();
    expect(asked('EcommStoreSubscribeNewsletter')[0]).toEqual({ input: { email: 'asha@example.com', source: 'ECOMM_STORE' } });
    unmount();
    const failed = await signUp(() => { throw new Error('Mail is down'); }, signInAs());
    await screen.findByRole('button', { name: 'Account menu' });
    await failed.user.type(failed.form.getByRole('textbox', { name: 'Email address' }), 'asha@example.com');
    await failed.user.click(failed.form.getByRole('button', { name: 'Subscribe' }));
    expect(await failed.form.findByText('Mail is down')).toBeTruthy();
  });
});

describe('the phone’s bottom bar', () => {
  const tabs = () => screen.queryByRole('navigation', { name: /^(?!Shop menu|Breadcrumb|More from the store).+/ });

  it('marks where the shopper is, and stays out of checkout', async () => {
    const { unmount } = await openStore('/c/dog-food', { ...withSettings({ autoship_enabled: true }), EcommStoreCategory: { storeCategory: null } });
    await waitFor(() => expect(within(tabs() as HTMLElement).getAllByRole('link')).toHaveLength(4));
    const current = within(tabs() as HTMLElement).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page');
    expect(current.map((a) => a.getAttribute('href'))).toEqual(['/shop']);
    unmount();
    await openStore('/checkout');
    expect(tabs()).toBeNull();
  });
});

describe('a card’s cart control', () => {
  const shelf = (answers: Answers = {}) => openStore('/shop', { EcommStoreSearch: { storeSearch: searchPage([card('bed', { title: 'Cosy bed' })]) }, ...answers });

  it('adds one, steps it, and takes it out again without leaving the shelf', async () => {
    // Something else is in the cart already: only the first product of all opens it.
    let cart = cartOf([cartLine('rope')]);
    const setTo = (quantity: number) => { cart = cartOf([cartLine('rope'), ...(quantity > 0 ? [cartLine('bed', { quantity })] : [])]); return cart; };
    const { user } = await shelf({
      EcommStoreCart: () => ({ storeCart: cart }),
      EcommStoreAddToCart: () => ({ storeAddToCart: setTo(1) }),
      EcommStoreSetCartQty: ({ qty }: { qty: number }) => ({ storeSetCartQty: setTo(qty) }),
    });
    await user.click(await screen.findByRole('button', { name: 'Add Cosy bed to cart' }));
    const more = await screen.findByTestId('product-card-inc');
    expect(document.activeElement).toBe(more);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(more);
    await waitFor(() => expect(screen.getByTestId('header-cart').getAttribute('aria-label')).toBe('Cart, 3 items'));
    await user.click(screen.getByTestId('product-card-dec'));
    await waitFor(() => expect(screen.getByTestId('header-cart').getAttribute('aria-label')).toBe('Cart, 2 items'));
    await user.click(screen.getByTestId('product-card-dec'));
    expect(await screen.findByRole('button', { name: 'Add Cosy bed to cart' })).toBe(document.activeElement);
  });

  it('counts a double tap once, and stays as it was when the server says no', async () => {
    const release = vi.fn();
    const { asked } = await shelf({ EcommStoreAddToCart: () => new Promise((_resolve, reject) => release.mockImplementation(() => reject(new Error('No more beds')))) });
    const add = await screen.findByRole('button', { name: 'Add Cosy bed to cart' });
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(() => expect(release.getMockImplementation()).toBeTruthy());
    release();
    expect(await screen.findByText('No more beds')).toBeTruthy();
    expect(asked('EcommStoreAddToCart')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Add Cosy bed to cart' })).toBeTruthy();
  });

  it('saves a product with the heart', async () => {
    const { user } = await shelf({ EcommStoreToggleWishlist: { storeToggleWishlist: ['bed'] } });
    const heart = await screen.findByRole('button', { name: /Cosy bed/, pressed: false });
    await user.click(heart);
    await waitFor(() => expect(heart.getAttribute('aria-pressed')).toBe('true'));
  });
});

describe('a festive look', () => {
  it('repaints the store while an occasion is on, and leaves the house colours otherwise', async () => {
    const pageColour = () => [...document.querySelectorAll('style')].map((style) => style.textContent).join('').match(/--store-cta:(#[0-9A-Fa-f]{6})/g)?.at(-1);
    const { unmount } = await openStore('/contact', withSettings({ active_occasion: { __typename: 'StoreActiveOccasion', slug: 'diwali', label: 'Diwali', theme: 'DIWALI', effects_enabled: false, greeting: '', logo_url: '', favicon_url: '', background_url: '', background_color: '', announcement_text: '', ends_at: null } }));
    await screen.findAllByTestId('announcement-bar');
    await waitFor(() => expect(pageColour()).not.toBe(`--store-cta:${STORE_PALETTES.light.cta}`));
    unmount();
  });
});
