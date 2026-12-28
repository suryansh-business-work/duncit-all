// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { banner } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';
import type { StoreBanner } from '../../../graphql/banners';
import { isOnPage } from '../useBanners';

setUpStoreApp();

const HOME = { EcommStoreHome: { storeHome: [] } };
const open = (banners: StoreBanner[], path = '/') => openStore(path, { ...HOME, EcommStoreBanners: { storeBanners: banners }, EcommStorePetPods: { storePetPods: [] } });

describe('the strips above the header', () => {
  it('say their line, with its own link and terms', async () => {
    await open([
      banner('sale', { text: 'Winter sale', icon: 'OFFER', link: '/deals', link_label: 'See deals', terms_link: '/pages/terms', terms_label: 'Terms apply' }),
      banner('plain', { text: 'New treats', link: '/shop', theme: 'SAND' }),
    ]);
    const sale = await screen.findByRole('complementary', { name: 'Winter sale' });
    expect(within(sale).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['See deals', '/deals'], ['Terms apply', '/pages/terms']]);
    // Without words of its own for the link, the whole line is the link.
    expect(screen.getByRole('link', { name: 'New treats' }).getAttribute('href')).toBe('/shop');
  });

  it('can be paused while they run across, and only then', async () => {
    const { user } = await open([banner('run', { text: 'Runs', animation: 'MARQUEE', marquee_direction: 'RIGHT' }), banner('beat', { text: 'Beats', animation: 'PULSE' }), banner('left', { text: 'Leftwards', animation: 'MARQUEE' })]);
    const strip = await screen.findByRole('complementary', { name: 'Runs' });
    await user.click(within(strip).getByRole('button', { name: 'Stop the moving text' }));
    await user.click(within(strip).getByRole('button', { name: 'Start the moving text' }));
    expect(within(strip).getByRole('button', { name: 'Stop the moving text' })).toBeTruthy();
    expect(within(screen.getByRole('complementary', { name: 'Beats' })).queryByRole('button', { name: /moving text/ })).toBeNull();
  });

  it('stay closed once a shopper closes one, except one that may not be closed', async () => {
    const strips = [banner('a', { text: 'Closable' }), banner('b', { text: 'Always here', dismissible: false })];
    const { user, unmount } = await open(strips);
    const first = await screen.findByRole('complementary', { name: 'Closable' });
    await user.click(within(first).getByRole('button', { name: 'Close this message' }));
    expect(screen.queryByText('Closable')).toBeNull();
    expect(within(screen.getByRole('complementary', { name: 'Always here' })).queryByRole('button')).toBeNull();
    unmount();
    await open(strips);
    expect(await screen.findByText('Always here')).toBeTruthy();
    expect(screen.queryByText('Closable')).toBeNull();
  });

  it('are only missing when they cannot load', async () => {
    const { asked } = await openStore('/', { ...HOME, EcommStoreBanners: () => { throw new Error('down'); } });
    await waitFor(() => expect(asked('EcommStoreBanners').length).toBeGreaterThan(0));
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
  });
});

describe('page banners', () => {
  it('stand at the top or the bottom of the pages they name', async () => {
    const banners = [
      banner('top', { kind: 'PAGE', heading: 'Pods this week', body: 'Bring a friend.', link: '/pet-pods', link_label: 'See pods', theme: 'RED' }),
      banner('foot', { kind: 'PAGE', position: 'BOTTOM', heading: 'Only on pods', theme: 'LIGHT', pages: ['/pet-pods'], dismissible: false }),
    ];
    const { unmount } = await open(banners);
    const top = await screen.findByRole('complementary', { name: 'Pods this week' });
    expect(within(top).getByText('Bring a friend.')).toBeTruthy();
    expect(within(top).getByRole('link', { name: 'See pods' }).getAttribute('href')).toBe('/pet-pods');
    expect(screen.queryByText('Only on pods')).toBeNull();
    unmount();
    const { user } = await open(banners, '/pet-pods');
    const foot = await screen.findByRole('complementary', { name: 'Only on pods' });
    expect(within(foot).queryByRole('link')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close this message' }));
    expect(screen.queryByText('Pods this week')).toBeNull();
  });

  it('show a picture whole, its phone one on a phone, as a link when it has one', async () => {
    const picture = { kind: 'PAGE', style: 'IMAGE', image_url: 'https://img.test/wide.jpg', mobile_image_url: 'https://img.test/phone.jpg', dark_image_url: 'https://img.test/night.jpg' } as const;
    const banners = [banner('a', { ...picture, image_alt: 'Harness sale', link: '/c/gear' }), banner('b', { ...picture, image_alt: 'Just a picture' })];
    const { unmount } = await open(banners);
    const linked = await screen.findByRole('link', { name: 'Harness sale' });
    expect(linked.getAttribute('href')).toBe('/c/gear');
    expect(linked.querySelector('img')?.getAttribute('src')).toBe('https://img.test/wide.jpg');
    expect(linked.querySelector('source')?.getAttribute('srcset')).toBe('https://img.test/phone.jpg');
    expect(screen.queryByRole('link', { name: 'Just a picture' })).toBeNull();
    unmount();
    localStorage.setItem('ecomm_preferences', JSON.stringify({ color: 'dark' }));
    await open(banners);
    expect((await screen.findByRole('img', { name: 'Just a picture' })).getAttribute('src')).toBe('https://img.test/night.jpg');
  });
});

describe('isOnPage', () => {
  it.each([
    [[], '/anything', true],
    [['/deals'], '/deals', true],
    [['/deals'], '/deals/x', false],
    [['/p/*'], '/p/bowl', true],
    [['/p/*', '/cart'], '/c/food', false],
  ])('%j on %s: %s', (pages, path, wanted) => {
    expect(isOnPage(pages, path)).toBe(wanted);
  });
});
