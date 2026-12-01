import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { AiMonitoringChip } from '../AiMonitoringChip';
import { useAiMonitoringStore } from '../useAiMonitoring';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
const config = {
  chip_enabled: true,
  chip_label: 'Checked by AI',
  dialog_title: '',
  dialog_intro: '',
  dialog_points: [],
  dialog_footnote: '',
  dismiss_label: '',
};

beforeEach(() => {
  jest.clearAllMocks();
  useAiMonitoringStore.setState({ config: null, asked: false });
  request.mockResolvedValue({ aiMonitoringConfig: config });
});

describe('AiMonitoringChip', () => {
  it('shows the admin’s words over the bundled ones, and explains what the check is', async () => {
    renderWithTheme(<AiMonitoringChip />);
    expect(await screen.findByText('Checked by AI')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-monitoring-chip'));
    expect(screen.getByText('This upload is checked by AI')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('ai-monitoring-dismiss'));
    expect(screen.queryByText('This upload is checked by AI')).toBeNull();
  });

  it('asks once for every field of a session', async () => {
    renderWithTheme(
      <>
        <AiMonitoringChip />
        <AiMonitoringChip />
      </>,
    );
    expect(await screen.findAllByText('Checked by AI')).toHaveLength(2);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('is hidden only when the admin switched it off', async () => {
    request.mockResolvedValue({ aiMonitoringConfig: { ...config, chip_enabled: false } });
    renderWithTheme(<AiMonitoringChip />);
    await waitFor(() => expect(screen.queryByTestId('ai-monitoring-chip')).toBeNull());
  });

  it('keeps the bundled notice when the settings cannot be read, and asks again later', async () => {
    request.mockRejectedValue(new Error('offline'));
    renderWithTheme(<AiMonitoringChip />);
    expect(await screen.findByText('AI Monitoring')).toBeOnTheScreen();
    await waitFor(() => expect(useAiMonitoringStore.getState().asked).toBe(false));
  });
});
