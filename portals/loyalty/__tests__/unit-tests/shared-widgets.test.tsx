/**
 * Shared Loyalty widgets: a doughnut with no value formatter keeps chart.js's
 * own tooltip line, and the member picker survives a search the server fails —
 * it lists nobody instead of throwing.
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import DoughnutCard from '../../src/components/DoughnutCard';
import MemberMultiPicker from '../../src/components/members/MemberMultiPicker';
import { COIN_USER_SEARCH } from '../../src/pages/duncit-coin/queries';
import { renderWithProviders } from '../testkit';

interface DoughnutProps {
  data: { labels: string[]; datasets: { data: number[] }[] };
  options: { plugins: { tooltip: { callbacks?: unknown } } };
}

vi.mock('react-chartjs-2', () => ({
  Doughnut: ({ data, options }: DoughnutProps) => (
    <div data-testid="doughnut">
      <span data-testid="doughnut-values">{data.datasets[0].data.join(',')}</span>
      <span data-testid="doughnut-callbacks">{options.plugins.tooltip.callbacks ? 'custom' : 'chart.js default'}</span>
    </div>
  ),
}));

describe('DoughnutCard', () => {
  it('leaves the tooltip line to chart.js when no formatter is given', () => {
    renderWithProviders(
      <DoughnutCard
        title="Paid since joining"
        ariaLabel="Paid since joining"
        slices={[
          { label: 'Paid', value: 30, color: '#2e7d32' },
          { label: 'Yet to pay', value: 34, color: '#ed6c02' },
        ]}
        loading={false}
        emptyText="Nobody has joined yet."
      />,
    );
    expect(screen.getByTestId('doughnut-values')).toHaveTextContent('30,34');
    expect(screen.getByTestId('doughnut-callbacks')).toHaveTextContent('chart.js default');
  });
});

describe('MemberMultiPicker', () => {
  it('lists nobody, and keeps working, when the member search fails', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <MemberMultiPicker value={[]} onChange={onChange} label="Members" helperText="One card each" />,
      { mocks: [{ request: { query: COIN_USER_SEARCH, variables: { term: 'asha' } }, error: new Error('search down') }] },
    );
    const box = screen.getByRole('combobox', { name: /^Members/ });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'asha' } });
    // Let the 300 ms debounce pass so the search goes out and fails.
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    await waitFor(() => expect(screen.getByText('No account matches that')).toBeInTheDocument());
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
