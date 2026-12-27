// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { card, searchPage } from '../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../__tests__/support/store-app';
import { StoreImage } from '../StoreImage';

const fromServer = vi.hoisted(() => ({ value: false }));
vi.mock('../../lib/hydration', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/hydration')>();
  return { ...real, startsFromServer: () => fromServer.value || real.startsFromServer() };
});

setUpStoreApp();
afterEach(() => {
  fromServer.value = false;
  vi.restoreAllMocks();
});

const complete = (value: boolean) => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(value);
const picture = () => screen.getByRole('img', { name: 'Bed' });

describe('a picture on its way', () => {
  it('holds its place until it arrives, and is fetched first when it is on the first screen', () => {
    complete(false);
    render(<StoreImage src="https://img.test/bed.jpg" alt="Bed" width={10} height={10} eager />);
    expect(picture().dataset.pending).toBe('true');
    expect(picture().getAttribute('fetchpriority')).toBe('high');
    expect(picture().getAttribute('loading')).toBe('eager');
    fireEvent.load(picture());
    expect(picture().dataset.pending).toBeUndefined();
  });

  it('waits for the shopper to come near, and gives way to the placeholder when it fails', () => {
    complete(false);
    render(<StoreImage src="https://img.test/bed.jpg" alt="Bed" width={10} height={10} />);
    expect(picture().getAttribute('loading')).toBe('lazy');
    expect(picture().getAttribute('fetchpriority')).toBe('auto');
    fireEvent.error(picture());
    expect(picture().getAttribute('src')).not.toBe('https://img.test/bed.jpg');
  });

  it('is just the picture when it is here already', () => {
    complete(true);
    render(<StoreImage src="https://img.test/bed.jpg" alt="Bed" width={10} height={10} />);
    expect(picture().dataset.pending).toBeUndefined();
  });
});

describe('a page on its way', () => {
  it.each([
    ['/', 'EcommStoreHome'],
    ['/c/beds', 'EcommStoreCategory'],
    ['/collections/winter', 'EcommStoreCollection'],
    ['/p/bed', 'EcommStoreProduct'],
    ['/shop', 'EcommStoreSearch'],
    ['/wishlist', 'EcommStoreWishlist'],
  ])('shows its own shape at %s', async (path, operation) => {
    const { asked } = await openStore(path, { [operation]: () => new Promise<never>(() => undefined), EcommStoreWishlistIds: { storeWishlistIds: ['bed'] } });
    await waitFor(() => expect(asked(operation)).toHaveLength(1));
    const shape = await screen.findByTestId('page-skeleton');
    expect(shape.getAttribute('role')).toBe('status');
    expect(shape.getAttribute('aria-label')).toBeTruthy();
    expect(shape.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(3);
  });

  it('has no boundary of its own round a page the server has drawn already', async () => {
    fromServer.value = true;
    await openStore('/contact');
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryByTestId('page-skeleton')).toBeNull();
  });

  it('gives way to the shelf', async () => {
    await openStore('/shop', { EcommStoreSearch: { storeSearch: searchPage([card('bed')]) } });
    await waitFor(() => expect(screen.getByRole('article')).toBeTruthy());
    act(() => undefined);
    expect(screen.queryByTestId('page-skeleton')).toBeNull();
  });

  it('gives way to a collection, or to saying there is none', async () => {
    const winter = { id: 'w', name: 'Winter', slug: 'winter', description: '', image_url: '', banner_url: '', seo_title: '', seo_description: '', __typename: 'StoreCollectionPage' };
    const { unmount } = await openStore('/collections/winter', { EcommStoreCollection: { storeCollection: winter }, EcommStoreSearch: { storeSearch: searchPage([card('coat')]) } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Winter' })).toBeTruthy();
    expect(await screen.findByRole('article')).toBeTruthy();
    unmount();
    await openStore('/collections/winter', { EcommStoreCollection: { storeCollection: null } });
    await waitFor(() => expect(screen.queryByTestId('page-skeleton')).toBeNull());
    expect(await screen.findByText('Page not found')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Winter' })).toBeNull();
  });

  it('gives way to what was saved, or to saying nothing was', async () => {
    const { unmount } = await openStore('/wishlist', { EcommStoreWishlist: { storeWishlist: [card('bed')] } });
    expect(await screen.findByRole('article')).toBeTruthy();
    unmount();
    await openStore('/wishlist', { EcommStoreWishlist: { storeWishlist: [] } });
    await waitFor(() => expect(screen.queryByTestId('page-skeleton')).toBeNull());
    expect(screen.queryByRole('article')).toBeNull();
  });
});
