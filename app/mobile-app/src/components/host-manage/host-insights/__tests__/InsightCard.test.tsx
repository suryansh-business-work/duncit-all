import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { InsightCard } from '@/components/host-manage/host-insights/InsightCard';
import { renderWithProviders } from '@/utils/test-utils';

const summary = [
  { label: 'Total pods', value: '7' },
  { label: 'Avg / month', value: '2.3' },
];

describe('InsightCard', () => {
  it('shows the explanation only after the info button is pressed, and toggles it back', () => {
    renderWithProviders(
      <InsightCard title="Pods" info="What the chart counts" empty={false}>
        <Text>chart</Text>
      </InsightCard>,
    );
    const button = screen.getByLabelText('About this chart');
    expect(screen.queryByText('What the chart counts')).toBeNull();
    fireEvent.press(button);
    expect(screen.getByText('What the chart counts')).toBeOnTheScreen();
    expect(button.props['aria-expanded']).toBe(true);
    fireEvent.press(button);
    expect(screen.queryByText('What the chart counts')).toBeNull();
  });

  it('draws one chip per summary item above the chart', () => {
    renderWithProviders(
      <InsightCard title="Pods" summary={summary} empty={false}>
        <Text>chart</Text>
      </InsightCard>,
    );
    expect(screen.getByTestId('insight-card-summary')).toBeOnTheScreen();
    expect(screen.getByText('Total pods')).toBeOnTheScreen();
    expect(screen.getByText('2.3')).toBeOnTheScreen();
    expect(screen.getByText('chart')).toBeOnTheScreen();
  });

  it('hides chips and chart behind the empty state, with no info button without info', () => {
    renderWithProviders(
      <InsightCard title="Pods" summary={summary} empty>
        <Text>chart</Text>
      </InsightCard>,
    );
    expect(screen.getByText('No data available')).toBeOnTheScreen();
    expect(screen.queryByTestId('insight-card-summary')).toBeNull();
    expect(screen.queryByText('chart')).toBeNull();
    expect(screen.queryByLabelText('About this chart')).toBeNull();
  });
});
