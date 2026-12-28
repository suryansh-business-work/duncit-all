// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';

import { scrollKey } from '../app/layout/AppShell';
import { shownSizes } from '../components/product-card/CardSizes';
import type { StoreCardOption } from '../graphql/catalog';
import { cartLine, cartOf } from './support/fixtures';
import { openStore, setUpStoreApp, type Answers } from './support/store-app';

setUpStoreApp();

const MAPS: Answers = { EcommStorePublicClientConfig: { publicClientConfig: { google_maps_api_key: 'maps-key', __typename: 'PublicClientConfig' } } };
const FULL_CART: Answers = { EcommStoreCart: { storeCart: cartOf([cartLine('bed')]) } };

/** The device's answer when the store asks where it is. */
function deviceAnswers(answer: 'here' | 'denied') {
  const getCurrentPosition = vi.fn((found: (p: unknown) => void, failed: (e: unknown) => void) =>
    answer === 'here' ? found({ coords: { latitude: 26.85, longitude: 80.99 } }) : failed({ code: 1 }),
  );
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
}

/** Google's answer for any spot; everything else still goes to the store's own server. */
function mapsFind(pincode: string) {
  const server = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
    String(url).includes('maps.googleapis.com')
      ? new Response(JSON.stringify({ status: 'OK', results: [{ address_components: [{ long_name: 'Lucknow', types: ['locality'] }, { long_name: pincode, types: ['postal_code'] }] }] }))
      : server(url, init),
  );
}

const ask = () => screen.findByRole('dialog', { name: 'Share your location' });

describe('the location question on opening the store', () => {
  beforeEach(() => localStorage.removeItem('ecomm_location_asked'));

  it('comes first, saves the location that was allowed, and opens the store', async () => {
    deviceAnswers('here');
    const { user } = await openStore('/contact', MAPS);
    mapsFind('226010');
    await user.click(await within(await ask()).findByRole('button', { name: 'Allow location' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(localStorage.getItem('ecomm_pincode')).toBe('226010');
    expect(screen.getAllByRole('button', { name: 'Deliver to 226010, change pincode' })).toHaveLength(2);
  });

  it('says what to do when the location is refused, and takes a typed pincode instead', async () => {
    deviceAnswers('denied');
    const { user } = await openStore('/contact', MAPS);
    const dialog = within(await ask());
    await user.click(await dialog.findByRole('button', { name: 'Allow location' }));
    expect(await dialog.findByText('Location permission was denied. Type the pincode instead.')).toBeTruthy();
    await user.type(dialog.getByRole('textbox'), '2260');
    await user.click(dialog.getByRole('button', { name: 'Save pincode' }));
    expect(await dialog.findByText('Enter a 6-digit pincode')).toBeTruthy();
    await user.type(dialog.getByRole('textbox'), '10');
    await user.click(dialog.getByRole('button', { name: 'Save pincode' }));
    await waitFor(() => expect(localStorage.getItem('ecomm_pincode')).toBe('226010'));
  });

  it('lets a shopper look around first, and asks again the next day only', async () => {
    const first = await openStore('/contact');
    await first.user.click(within(await ask()).getByRole('button', { name: 'Look around first' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(localStorage.getItem('ecomm_pincode')).toBeNull();
    first.unmount();
    const second = await openStore('/contact');
    expect(screen.queryByRole('dialog')).toBeNull();
    second.unmount();
    localStorage.setItem('ecomm_location_asked', new Date(Date.now() - 86_400_000).toDateString());
    await openStore('/contact');
    expect(await ask()).toBeTruthy();
  });

  it('is not put to a crawler, nor to a shopper whose pincode is known', async () => {
    localStorage.setItem('ecomm_pincode', '226010');
    const known = await openStore('/contact');
    expect(screen.queryByRole('dialog')).toBeNull();
    known.unmount();
    localStorage.removeItem('ecomm_pincode');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Googlebot/2.1');
    await openStore('/contact');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves the welcome pages for a visit where the location is already known', async () => {
    localStorage.removeItem('ecomm_onboarded');
    const home: Answers = { EcommStoreHome: { storeHome: [] } };
    const first = await openStore('/', home);
    expect(await ask()).toBeTruthy();
    expect(screen.queryByText('Smart pet care')).toBeNull();
    first.unmount();
    localStorage.setItem('ecomm_pincode', '226010');
    await openStore('/', home);
    expect(await screen.findByRole('dialog', { name: 'Smart pet care' })).toBeTruthy();
  });
});

describe('changing the location from the header', () => {
  it('fills the field from the device and keeps the dialog up to check it', async () => {
    localStorage.setItem('ecomm_pincode', '201017');
    deviceAnswers('here');
    const { user } = await openStore('/contact', MAPS);
    mapsFind('226010');
    await user.click(screen.getAllByRole('button', { name: 'Deliver to 201017, change pincode' })[0]);
    const dialog = within(await screen.findByRole('dialog', { name: 'Where should we deliver?' }));
    await user.click(await dialog.findByRole('button', { name: 'Use my location' }));
    expect(await dialog.findByText('Detected Lucknow, pincode 226010')).toBeTruthy();
    expect(dialog.getByRole<HTMLInputElement>('textbox').value).toBe('226010');
    expect(localStorage.getItem('ecomm_pincode')).toBe('201017');
  });
});

describe('checking out with no location', () => {
  it('holds the cart’s checkout until a pincode is given', async () => {
    const { user } = await openStore('/cart', FULL_CART);
    const main = within(screen.getByRole('main'));
    expect(await main.findByText('Allow your location, or type your pincode, to check out.')).toBeTruthy();
    expect(main.queryByRole('link', { name: 'Checkout' })).toBeNull();
    await user.click(main.getByRole('button', { name: 'Allow location' }));
    const dialog = within(await ask());
    await user.type(dialog.getByRole('textbox'), '226010');
    await user.click(dialog.getByRole('button', { name: 'Save pincode' }));
    expect((await main.findByRole('link', { name: 'Checkout' })).getAttribute('href')).toBe('/checkout');
  });

  it('holds the checkout page itself, and can be closed again', async () => {
    const { user } = await openStore('/checkout', FULL_CART);
    const main = within(screen.getByRole('main'));
    await user.click(await main.findByRole('button', { name: 'Allow location' }));
    await user.click(within(await ask()).getByRole('button', { name: 'Look around first' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(main.queryByRole('textbox', { name: /Full name/ })).toBeNull();
  });
});

describe('the phone’s bottom bar', () => {
  it('steps aside on the way down the page and comes back on the way up', async () => {
    await openStore('/contact');
    const bar = screen.getByRole('link', { name: 'Shop' }).closest('nav') as HTMLElement;
    const scrollTo = (y: number) => {
      Object.defineProperty(window, 'pageYOffset', { configurable: true, value: y });
      act(() => void fireEvent.scroll(window));
      return getComputedStyle(bar).transform;
    };
    scrollTo(100);
    expect(scrollTo(600)).toBe('translate(-50%, 200%)');
    expect(scrollTo(300)).toBe('translateX(-50%)');
  });
});

describe('small rules', () => {
  const option = (id: string) => ({ variant_id: id, label: id }) as StoreCardOption;
  const four = ['1kg', '3kg', '10kg', '400g'].map(option);

  it('always shows the size a card prices', () => {
    expect(shownSizes(four, '400g').map((o) => o.label)).toEqual(['400g', '1kg', '3kg']);
    expect(shownSizes(four, '3kg').map((o) => o.label)).toEqual(['1kg', '3kg', '10kg']);
    expect(shownSizes(four, 'gone').map((o) => o.label)).toEqual(['1kg', '3kg', '10kg']);
  });

  it('starts a page opened from outside at its own scroll, not the last page’s', () => {
    expect(scrollKey({ key: 'default', pathname: '/cart' })).toBe('/cart');
    expect(scrollKey({ key: 'k1', pathname: '/cart' })).toBe('k1');
  });
});
