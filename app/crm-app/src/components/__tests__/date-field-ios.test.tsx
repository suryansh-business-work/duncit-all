import { fireEvent, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { DateField } from '@/components/DateField';
import { opensInSheet } from '@/components/date-picker/platform';
import { useAppearanceStore } from '@/stores/appearance.store';
import { renderWithTheme } from '@/test-utils';

const sheetPhone = opensInSheet as jest.Mock;
const realPlatform = jest.requireActual<typeof import('@/components/date-picker/platform')>(
  '@/components/date-picker/platform',
);

const onChange = jest.fn();
const VALUE = new Date(2026, 4, 10, 9, 30);

const draw = (props: Partial<React.ComponentProps<typeof DateField>> = {}) =>
  renderWithTheme(
    <DateField
      label="Follow-up"
      value={null}
      onChange={onChange}
      mode="datetime"
      placeholder="Pick one"
      testID="when"
      {...props}
    />,
  );

const openSheet = () => fireEvent.press(screen.getByTestId('when'));
const picker = () => screen.getByTestId('when-picker');

beforeEach(() => {
  jest.clearAllMocks();
  sheetPhone.mockReturnValue(true);
});
afterAll(() => sheetPhone.mockReturnValue(false));

describe('which phones get the sheet', () => {
  it('is iOS only: Android has its own dialog', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(realPlatform.opensInSheet()).toBe(true);
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(realPlatform.opensInSheet()).toBe(false);
  });
});

describe('DateField on iOS', () => {
  it('shows the picker in a sheet and hands over the turned value on Done', () => {
    draw({ value: VALUE });
    expect(screen.queryByTestId('when-sheet')).toBeNull();
    openSheet();

    expect(DateTimePickerAndroid.open).not.toHaveBeenCalled();
    expect(picker().props).toMatchObject({ value: VALUE, mode: 'datetime', display: 'spinner' });
    const chosen = new Date(2026, 5, 1, 18, 0);
    fireEvent(picker(), 'valueChange', {}, chosen);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('when-done'));

    expect(onChange).toHaveBeenCalledWith(chosen);
    expect(screen.queryByTestId('when-sheet')).toBeNull();
  });

  it('changes nothing on Cancel', () => {
    draw({ value: VALUE });
    openSheet();
    fireEvent(picker(), 'valueChange', {}, new Date(2027, 0, 1));
    fireEvent.press(screen.getByTestId('when-cancel'));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByTestId('when-sheet')).toBeNull();
  });

  it('starts an empty field on now', () => {
    jest.useFakeTimers().setSystemTime(VALUE);
    draw({ mode: 'date' });
    openSheet();
    expect(picker().props.value).toEqual(VALUE);
    fireEvent.press(screen.getByTestId('when-done'));
    expect(onChange).toHaveBeenCalledWith(VALUE);
    jest.useRealTimers();
  });

  it('keeps the starting value inside the limits, so Done never gives a refused date', () => {
    const minimumDate = new Date(2030, 0, 1);
    draw({ value: VALUE, minimumDate });
    openSheet();
    fireEvent.press(screen.getByTestId('when-done'));
    expect(onChange).toHaveBeenLastCalledWith(minimumDate);

    const maximumDate = new Date(2020, 0, 1);
    screen.unmount();
    draw({ value: VALUE, maximumDate });
    openSheet();
    fireEvent.press(screen.getByTestId('when-done'));
    expect(onChange).toHaveBeenLastCalledWith(maximumDate);
  });

  it('draws the wheels in the app’s own light or dark choice', () => {
    useAppearanceStore.setState({ mode: 'light' });
    draw({ value: VALUE });
    openSheet();
    expect(picker().props.themeVariant).toBe('light');
  });
});
