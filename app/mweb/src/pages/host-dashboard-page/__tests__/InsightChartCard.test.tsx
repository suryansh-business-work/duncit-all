import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import InsightChartCard from '../InsightChartCard';

describe('InsightChartCard', () => {
  it('renders title, action and children when not empty, without drawing the subtitle', () => {
    render(
      <InsightChartCard
        title="Earnings over time"
        subtitle="Last 30 days"
        empty={false}
        action={<button type="button">Filter</button>}
      >
        <div>chart body</div>
      </InsightChartCard>,
    );
    expect(screen.getByText('Earnings over time')).toBeInTheDocument();
    // The subtitle prop is still accepted but intentionally not rendered.
    expect(screen.queryByText('Last 30 days')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
    expect(screen.getByText('chart body')).toBeInTheDocument();
    expect(screen.queryByText('No data available')).not.toBeInTheDocument();
  });

  it('shows the empty state and hides children when empty', () => {
    render(
      <InsightChartCard title="Pods" empty>
        <div>hidden chart</div>
      </InsightChartCard>,
    );
    expect(screen.getByText('Pods')).toBeInTheDocument();
    expect(screen.getByTestId('insight-card-empty')).toBeInTheDocument();
    expect(screen.getByText('No data available')).toBeInTheDocument();
    expect(screen.queryByText('hidden chart')).not.toBeInTheDocument();
  });

  it('omits the subtitle when not provided', () => {
    render(
      <InsightChartCard title="Only title" empty={false}>
        <span>content</span>
      </InsightChartCard>,
    );
    expect(screen.getByText('Only title')).toBeInTheDocument();
    expect(screen.getByText('content')).toBeInTheDocument();
    expect(screen.queryByText('Last 30 days')).not.toBeInTheDocument();
  });
});

describe('InsightChartCard info and summary', () => {
  const summary = [
    { label: 'Total pods', value: '7' },
    { label: 'Avg / month', value: '2.3' },
  ];

  it('toggles the explanation from the info button and reports it as expanded', () => {
    render(
      <InsightChartCard title="Pods" info="What the chart counts" empty={false}>
        <div>chart</div>
      </InsightChartCard>,
    );
    const button = screen.getByRole('button', { name: 'About this chart' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('What the chart counts')).not.toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('What the chart counts')).toBeVisible();
  });

  it('draws one chip per summary item above the chart', () => {
    render(
      <InsightChartCard title="Pods" summary={summary} empty={false}>
        <div>chart</div>
      </InsightChartCard>,
    );
    const row = screen.getByTestId('insight-card-summary');
    expect(within(row).getByText('Total pods')).toBeInTheDocument();
    expect(within(row).getByText('7')).toBeInTheDocument();
    expect(within(row).getByText('2.3')).toBeInTheDocument();
  });

  it('hides the chips with the chart when empty, and has no info button without info', () => {
    render(
      <InsightChartCard title="Pods" summary={summary} empty>
        <div>chart</div>
      </InsightChartCard>,
    );
    expect(screen.queryByTestId('insight-card-summary')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'About this chart' })).not.toBeInTheDocument();
  });
});
