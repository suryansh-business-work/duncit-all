// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';

import { SETTINGS } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';
import { isOpenWhileClosed } from '../../../app/route-paths';

setUpStoreApp();

const closed = (over: object = {}) => ({ EcommStoreSettings: { storeSettings: { ...SETTINGS, store_enabled: false, ...over } } });

describe('a switched-off store', () => {
  it('shows "Opening soon" instead of the shop, and leads a past customer to the complaint form', async () => {
    const { user, at } = await openStore('/shop', closed({ support_email: 'help@store.test' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Opening soon');
    expect(screen.getByRole('link', { name: 'help@store.test' }).getAttribute('href')).toBe('mailto:help@store.test');
    expect(screen.getByRole('link', { name: 'Track your order' }).getAttribute('href')).toBe('/track');

    await user.click(screen.getByRole('link', { name: 'Complaints & disputes' }));
    expect(await screen.findByTestId('complaint-form')).toBeTruthy();
    expect(at()).toBe('/grievance');
  });

  it('leaves the support line out when there is no address', async () => {
    await openStore('/', closed({ support_email: '' }));
    expect(screen.queryByText(/Questions in the meantime/)).toBeNull();
  });

  it('keeps only what a past customer needs open', () => {
    for (const path of ['/legal', '/grievance', '/pages/returns', '/contact', '/track', '/account/orders', '/account/orders/ORD-1', '/account/returns']) {
      expect(isOpenWhileClosed(path)).toBe(true);
    }
    for (const path of ['/', '/shop', '/p/kibble', '/cart', '/checkout', '/autoship']) {
      expect(isOpenWhileClosed(path)).toBe(false);
    }
  });
});
