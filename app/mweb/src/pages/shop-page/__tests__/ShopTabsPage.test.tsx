import '@testing-library/jest-dom/vitest';
import type { HTMLAttributes, ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import ShopTabsPage from '../ShopTabsPage';

// Each half has its own tests; here only the switch between them matters.
vi.mock('..', () => ({
  default: ({ tabs, panelProps }: { tabs: ReactNode; panelProps: HTMLAttributes<HTMLElement> }) => (
    <div data-testid="catalogue">
      {tabs}
      <div {...panelProps}>products</div>
    </div>
  ),
}));
vi.mock('../ShopHeader', () => ({ default: () => <div data-testid="shop-header" /> }));
vi.mock('../PodRentTab', () => ({ default: () => <div data-testid="rent-tab" /> }));

const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ShopTabsPage />
    </MemoryRouter>,
  );

describe('ShopTabsPage', () => {
  it('hands the catalogue the switch and its panel, then swaps to Pod Rent under the same header', () => {
    open('/shop');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('products');
    expect(screen.queryByTestId('rent-tab')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('shop-tab-rent'));
    expect(screen.queryByTestId('catalogue')).not.toBeInTheDocument();
    expect(screen.getByTestId('shop-header')).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toContainElement(screen.getByTestId('rent-tab'));
  });

  it('opens on Pod Rent when the address says so', () => {
    open('/shop?selectedtab=rent');
    expect(screen.getByTestId('rent-tab')).toBeInTheDocument();
    expect(screen.getByTestId('shop-tab-rent')).toHaveAttribute('aria-selected', 'true');
  });
});
