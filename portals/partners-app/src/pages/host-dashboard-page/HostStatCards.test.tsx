import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { formatMoney } from '@duncit/utils';
import HostStatCards from './HostStatCards';
import { renderWithProviders } from '../../__tests__/render';

afterEach(cleanup);

const EARNINGS = {
  currency_symbol: '₹',
  lifetime_earnings: 52000,
  this_month_earnings: 8000,
  pending_amount: 2500,
  pods_completed: 14,
};
const COUNTS = { upcoming: 3, ongoing: 1, completed: 14, cancelled: 2 };

const toggle = () => screen.getByTestId('host-stat-more-toggle');
const fold = () => document.getElementById(toggle().getAttribute('aria-controls') ?? '');

describe('HostStatCards', () => {
  it('leads with earnings, this month, the pending payout and upcoming pods', () => {
    renderWithProviders(<HostStatCards earnings={EARNINGS} counts={COUNTS} loading={false} />);
    const money = (value: number) => formatMoney(value, { symbol: '₹' });
    expect(screen.getByTestId('host-stat-lifetime').textContent).toContain(money(52000));
    expect(screen.getByTestId('host-stat-this_month').textContent).toContain(money(8000));
    expect(screen.getByTestId('host-stat-pending').textContent).toContain(money(2500));
    expect(screen.getByTestId('host-stat-upcoming').textContent).toContain('3');
    ['lifetime', 'this_month', 'pending', 'upcoming'].forEach((key) =>
      expect(fold()?.contains(screen.getByTestId(`host-stat-${key}`))).toBe(false),
    );
  });

  it('folds total and completed pods under "See more", and opens them on a click', () => {
    renderWithProviders(<HostStatCards earnings={EARNINGS} counts={COUNTS} loading={false} />);
    // Every pod the host has had, whatever its state: 3 + 1 + 14 + 2.
    expect(fold()?.contains(screen.getByTestId('host-stat-total'))).toBe(true);
    expect(screen.getByTestId('host-stat-total').textContent).toContain('20');
    expect(fold()?.contains(screen.getByTestId('host-stat-completed'))).toBe(true);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle());
    expect(toggle().textContent).toBe('See less');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
  });
});
