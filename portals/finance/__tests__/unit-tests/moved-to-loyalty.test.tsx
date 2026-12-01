/** Duncit Coin, gift cards and referrals moved to Loyalty: an old Finance bookmark lands on the same screen there. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import MovedToLoyalty from '../../src/components/MovedToLoyalty';
import { urlConfigs } from '../../src/config/url-configs';

const replace = vi.fn();

beforeEach(() => {
  replace.mockClear();
  vi.stubGlobal('location', { ...globalThis.location, replace });
});
afterEach(() => vi.unstubAllGlobals());

const open = (from: string, to: string) =>
  render(
    <MemoryRouter initialEntries={[from]}>
      <MovedToLoyalty to={to} />
    </MemoryRouter>,
  );

describe('MovedToLoyalty', () => {
  it('sends the browser to the screen’s address in Loyalty, whatever it was here', () => {
    open('/coin-settings', '/duncit-coin/settings');
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith(`${urlConfigs.loyaltyUrl}/duncit-coin/settings`);
  });

  it('carries a bookmarked filter along', () => {
    open('/gift-cards?selectedtab=logs', '/gift-cards/virtual/logs');
    expect(replace).toHaveBeenCalledWith(`${urlConfigs.loyaltyUrl}/gift-cards/virtual/logs?selectedtab=logs`);
  });

  it('says where it is going, and links there for a browser that stays', () => {
    open('/referrals', '/referrals/history');
    expect(screen.getByRole('status')).toHaveTextContent('This screen moved to the Loyalty console. Taking you there…');
    expect(screen.getByRole('link', { name: 'Open it in the Loyalty console' })).toHaveAttribute(
      'href',
      `${urlConfigs.loyaltyUrl}/referrals/history`,
    );
  });
});
