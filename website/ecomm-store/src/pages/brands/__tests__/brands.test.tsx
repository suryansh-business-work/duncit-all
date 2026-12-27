// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';

import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';

setUpStoreApp();

describe('/brands', () => {
  it('shows each brand with its whole logo and the way to its shelf', async () => {
    const brand = (id: string, tagline: string) => ({ id, name: `Brand ${id}`, slug: id, logo_url: `https://img.test/${id}.png`, tagline, __typename: 'StoreBrand' });
    await openStore('/brands', { EcommStoreBrands: { storeBrands: [brand('duncit', 'Happy tails'), brand('other', '')] } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Brands' })).toBeTruthy();
    const link = await screen.findByRole('link', { name: /Shop Brand duncit/ });
    expect(link.getAttribute('href')).toBe('/brand/duncit');
    expect(within(link).getByText('Happy tails')).toBeTruthy();
    expect(link.querySelector('img')?.getAttribute('src')).toBe('https://img.test/duncit.png');
    expect(screen.getByRole('link', { name: /Shop Brand other/ })).toBeTruthy();
  });
});
