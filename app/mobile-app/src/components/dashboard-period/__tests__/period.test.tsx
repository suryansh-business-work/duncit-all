import { fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';
import { parseIsoDay } from '@duncit/datetime';
import { zonedToday } from '@duncit/utils';

import { useDateFormat } from '@/hooks/useDateFormat';
import { renderWithProviders } from '@/utils/test-utils';

import { CustomPeriodDialog } from '../CustomPeriodDialog';
import { PeriodPicker } from '../PeriodPicker';
import type { DashboardPeriodChoice, DashboardWindow } from '../dashboardPeriod';

jest.mock('@duncit/datetime', () => {
  const actual = jest.requireActual('@duncit/datetime');
  return { ...actual, parseIsoDay: jest.fn(actual.parseIsoDay) };
});

// The member calendar has its own tests; here a plain box stands in for it,
// so the dialog's own rules can be driven by typing a day.
jest.mock('@/components/wallet/StatementDialog/StatementDateField', () => {
  const { Text, TextInput, View } = jest.requireActual('react-native');
  return {
    StatementDateField: (props: {
      testID: string;
      label: string;
      value: string;
      onChange: (day: string) => void;
      maxDate: Date;
      error?: string;
    }) => (
      <View>
        <TextInput
          testID={props.testID}
          accessibilityLabel={props.label}
          value={props.value}
          onChangeText={props.onChange}
        />
        <Text testID={`${props.testID}-max`}>{props.maxDate.toISOString()}</Text>
        {props.error ? <Text testID={`${props.testID}-error`}>{props.error}</Text> : null}
      </View>
    ),
  };
});

const WINDOW: DashboardWindow = {
  from: '2026-08-31T18:30:00.000Z',
  to: '2026-11-30T18:29:59.999Z',
  days: { from: '2026-09-01', to: '2026-11-30' },
};
const LAST_3: DashboardPeriodChoice = { preset: 'LAST_3_MONTHS', from: '', to: '' };

const renderDialog = (from = '', to = '') => {
  const onApply = jest.fn();
  const onClose = jest.fn();
  renderWithProviders(
    <CustomPeriodDialog open from={from} to={to} onApply={onApply} onClose={onClose} />,
  );
  return { onApply, onClose };
};

beforeEach(() => jest.clearAllMocks());

describe('PeriodPicker', () => {
  it('names each period and writes out the days the current one covers', () => {
    const fmt = renderHook(() => useDateFormat()).result.current;
    renderWithProviders(<PeriodPicker choice={LAST_3} window={WINDOW} onChange={jest.fn()} />);
    expect(screen.getByTestId('dashboard-period-TODAY').props['aria-label']).toBe('Today');
    expect(screen.getByTestId('dashboard-period-THIS_WEEK').props['aria-label']).toBe('This week');
    expect(screen.getByTestId('dashboard-period-THIS_MONTH').props['aria-label']).toBe(
      'This month',
    );
    expect(screen.getByTestId('dashboard-period-THIS_YEAR').props['aria-label']).toBe('This year');
    expect(screen.getByTestId('dashboard-period-LAST_3_MONTHS').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('dashboard-period-range')).toHaveTextContent(
      `${fmt.formatDay('2026-09-01')} – ${fmt.formatDay('2026-11-30')}`,
    );
    expect(screen.queryByTestId('dashboard-period-change')).toBeNull();
  });

  it('switches straight to a preset period', () => {
    const onChange = jest.fn();
    renderWithProviders(<PeriodPicker choice={LAST_3} window={WINDOW} onChange={onChange} />);
    fireEvent.press(screen.getByTestId('dashboard-period-THIS_FINANCIAL_YEAR'));
    expect(onChange).toHaveBeenCalledWith({ preset: 'THIS_FINANCIAL_YEAR', from: '', to: '' });
  });

  it('asks for two days before switching to Custom, starting from the days shown', async () => {
    const onChange = jest.fn();
    renderWithProviders(<PeriodPicker choice={LAST_3} window={WINDOW} onChange={onChange} />);
    fireEvent.press(screen.getByTestId('dashboard-period-CUSTOM'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('period-custom-from').props.value).toBe('2026-09-01');
    fireEvent.changeText(screen.getByTestId('period-custom-from'), '2025-04-10');
    fireEvent.changeText(screen.getByTestId('period-custom-to'), '2025-04-20');
    fireEvent.press(screen.getByTestId('period-custom-apply'));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        preset: 'CUSTOM',
        from: '2025-04-10',
        to: '2025-04-20',
      }),
    );
  });

  it('keeps the period when the dialog is cancelled', () => {
    const onChange = jest.fn();
    renderWithProviders(<PeriodPicker choice={LAST_3} window={WINDOW} onChange={onChange} />);
    fireEvent.press(screen.getByTestId('dashboard-period-CUSTOM'));
    fireEvent.press(screen.getByTestId('period-custom-cancel'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('lets a custom period change its days, starting from its own', () => {
    const custom: DashboardPeriodChoice = {
      preset: 'CUSTOM',
      from: '2025-05-01',
      to: '2025-05-31',
    };
    renderWithProviders(<PeriodPicker choice={custom} window={WINDOW} onChange={jest.fn()} />);
    fireEvent.press(screen.getByTestId('dashboard-period-change'));
    expect(screen.getByTestId('period-custom-from').props.value).toBe('2025-05-01');
    expect(screen.getByTestId('period-custom-to').props.value).toBe('2025-05-31');
  });
});

describe('CustomPeriodDialog', () => {
  it('says what a custom period may be and applies two good days', async () => {
    const { onApply } = renderDialog('2025-04-10', '2025-04-20');
    expect(screen.getByText('Pick your dates')).toBeTruthy();
    expect(screen.getByText('Up to one year (366 days), ending today at the latest.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('period-custom-apply'));
    await waitFor(() => expect(onApply).toHaveBeenCalledWith('2025-04-10', '2025-04-20'));
  });

  it('refuses an empty period beside the From box', async () => {
    const { onApply } = renderDialog();
    fireEvent.press(screen.getByTestId('period-custom-apply'));
    await waitFor(() => expect(screen.getByTestId('period-custom-from-error')).toBeTruthy());
    expect(onApply).not.toHaveBeenCalled();
  });

  it('refuses days the wrong way round, or in the future', async () => {
    const { onApply } = renderDialog('2025-04-20', '2025-04-10');
    fireEvent.press(screen.getByTestId('period-custom-apply'));
    await waitFor(() => expect(screen.getByTestId('period-custom-to-error')).toBeTruthy());
    fireEvent.changeText(screen.getByTestId('period-custom-to'), '2099-01-01');
    fireEvent.press(screen.getByTestId('period-custom-apply'));
    await waitFor(() => expect(screen.getByTestId('period-custom-to-error')).toBeTruthy());
    expect(onApply).not.toHaveBeenCalled();
  });

  it('closes on Cancel', () => {
    const { onClose } = renderDialog();
    fireEvent.press(screen.getByTestId('period-custom-cancel'));
    expect(onClose).toHaveBeenCalled();
  });

  it('lets nothing after today be picked, falling back to now if today cannot be read', () => {
    const fmt = renderHook(() => useDateFormat()).result.current;
    const actual = jest.requireActual('@duncit/datetime');
    const today = actual.parseIsoDay(zonedToday(new Date(), fmt.timeZone)) as Date;
    renderDialog();
    expect(screen.getByTestId('period-custom-from-max')).toHaveTextContent(today.toISOString());
    expect(screen.getByTestId('period-custom-to-max')).toHaveTextContent(today.toISOString());
    screen.unmount();

    jest.mocked(parseIsoDay).mockImplementation(() => null);
    renderDialog();
    const fallback = Date.parse(
      String(screen.getByTestId('period-custom-from-max').props.children),
    );
    // The app's own clock moves in steps, so "now" may be a moment behind this line.
    const behind = Date.now() - fallback;
    expect(behind).toBeGreaterThanOrEqual(0);
    expect(behind).toBeLessThan(60_000);
    jest.mocked(parseIsoDay).mockImplementation(actual.parseIsoDay);
  });
});
