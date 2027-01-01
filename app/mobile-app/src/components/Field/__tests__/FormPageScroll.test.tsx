import { screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { renderWithProviders } from '@/utils/test-utils';
import {
  createFieldErrorRegistry,
  ERROR_REVEAL_DELAY_MS,
  FieldErrorText,
  FormPageScroll,
  showFirstErrorSoon,
} from '..';

afterEach(() => {
  jest.useRealTimers();
});

describe('FormPageScroll', () => {
  it('hands a passed registry its scroll view, its content and each error line', () => {
    const registry = createFieldErrorRegistry();
    const attach = jest.spyOn(registry, 'attach');
    const attachContent = jest.spyOn(registry, 'attachContent');
    const add = jest.spyOn(registry, 'add');
    renderWithProviders(
      <FormPageScroll registry={registry}>
        <FieldErrorText>City is required</FieldErrorText>
      </FormPageScroll>,
    );
    expect(screen.getByText('City is required')).toBeOnTheScreen();
    expect(attach).toHaveBeenCalledWith(expect.anything());
    expect(attachContent).toHaveBeenCalledWith(expect.anything());
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('keeps its own registry when none is passed', () => {
    renderWithProviders(
      <FormPageScroll>
        <Text>Billing address</Text>
      </FormPageScroll>,
    );
    expect(screen.getByText('Billing address')).toBeOnTheScreen();
  });
});

describe('showFirstErrorSoon', () => {
  it('scrolls only once the errors have had time to be drawn', () => {
    jest.useFakeTimers();
    const registry = createFieldErrorRegistry();
    const showFirst = jest.spyOn(registry, 'showFirst');
    showFirstErrorSoon(registry);
    jest.advanceTimersByTime(ERROR_REVEAL_DELAY_MS - 1);
    expect(showFirst).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(showFirst).toHaveBeenCalledTimes(1);
  });

  it('does nothing on a form that keeps no registry', () => {
    jest.useFakeTimers();
    showFirstErrorSoon(null);
    expect(jest.getTimerCount()).toBe(0);
  });
});
