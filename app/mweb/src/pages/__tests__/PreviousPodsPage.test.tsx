import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';

import PreviousPodsPage from '../PreviousPodsPage';

const pods = [
  { id: 'new', pod_date_time: '2021-01-01T00:00:00.000Z', pod_amount: 100 },
  { id: 'old', pod_date_time: '2020-01-01T00:00:00.000Z', pod_amount: 0 },
];

vi.mock('../home-page/useHomeData', () => ({
  useHomeData: () => ({ previousPods: pods, loading: false, error: undefined, categoryChips: [] }),
}));
vi.mock('../pod-list', () => ({
  default: (p: { pods: { id: string }[]; filterAction: ReactNode }) => (
    <>
      <div data-testid="order">{p.pods.map((pod) => pod.id).join(',')}</div>
      {p.filterAction}
    </>
  ),
}));

const order = () => screen.getByTestId('order').textContent;
const sortBy = (value: string) => {
  fireEvent.mouseDown(within(screen.getByTestId('filter-sort')).getByRole('combobox'));
  fireEvent.click(screen.getByTestId(`filter-sort-${value}`));
};

describe('PreviousPodsPage', () => {
  it('reads newest first, re-orders from the Sort by row and resets to newest', () => {
    render(<PreviousPodsPage superCategorySlug="" locationId="l1" zoneName="" />);
    expect(order()).toBe('new,old');

    fireEvent.click(screen.getByTestId('home-filter-button'));
    // Newest first is this page's starting order, so there is nothing to reset yet.
    expect(screen.getByTestId('home-filter-reset')).toBeDisabled();

    sortBy('DATE_ASC');
    expect(order()).toBe('old,new');
    sortBy('PRICE_DESC');
    expect(order()).toBe('new,old');
    sortBy('PRICE_ASC');
    expect(order()).toBe('old,new');

    fireEvent.click(screen.getByTestId('home-filter-reset'));
    expect(order()).toBe('new,old');
  });
});
