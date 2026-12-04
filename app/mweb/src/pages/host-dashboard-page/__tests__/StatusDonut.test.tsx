import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import StatusDonut from '../StatusDonut';

// x-charts uses ResizeObserver + matchMedia (not implemented in jsdom).
beforeAll(() => {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = RO as unknown as typeof ResizeObserver;
  if (!globalThis.matchMedia) {
    globalThis.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }
});

const slices = [
  { label: 'Upcoming', value: 1, color: '#f59e0b' },
  { label: 'Ongoing', value: 1, color: '#22c55e' },
  { label: 'Completed', value: 1, color: '#3b82f6' },
  { label: 'Cancelled', value: 0, color: '#ef4444' },
];

describe('StatusDonut', () => {
  it('puts the total number of pods in the centre', () => {
    render(<StatusDonut slices={slices} />);
    expect(screen.getByTestId('insights-donut-total')).toHaveTextContent('3');
    expect(screen.getByText('Total pods')).toBeInTheDocument();
  });

  it('lists every state with its count and a share that adds up to 100%', () => {
    render(<StatusDonut slices={slices} />);
    const rows = screen.getAllByTestId('insights-legend-row');
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText('Upcoming')).toBeInTheDocument();
    expect(within(rows[0]).getByText('1 · 34%')).toBeInTheDocument();
    expect(within(rows[1]).getByText('1 · 33%')).toBeInTheDocument();
    expect(within(rows[2]).getByText('1 · 33%')).toBeInTheDocument();
    expect(within(rows[3]).getByText('0 · 0%')).toBeInTheDocument();
  });
});
