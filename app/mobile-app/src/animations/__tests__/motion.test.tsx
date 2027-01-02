import { act, fireEvent, screen } from '@testing-library/react-native';
import { Animated, Text } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { motion } from '@duncit/auth-tokens';
import { ROW_SWIPE_ACTION_WIDTH } from '@duncit/utils';

import { DrawnTick } from '@/animations/DrawnTick';
import { RollingNumber } from '@/animations/RollingNumber';
import { SwipeToDelete } from '@/animations/SwipeToDelete';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders, TestProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));
const reduce = jest.mocked(useReduceMotion);

beforeEach(() => reduce.mockReturnValue(false));
afterEach(() => jest.restoreAllMocks());

describe('SwipeToDelete', () => {
  const drag = (translationX: number, last: typeof State.END | typeof State.CANCELLED) =>
    act(() => {
      fireGestureHandler(getByGestureTestId('row'), [
        { state: State.BEGAN, translationX: 0 },
        { state: State.ACTIVE, translationX: 0 },
        { state: State.ACTIVE, translationX },
        { state: last, translationX },
      ]);
    });

  const renderRow = () => {
    const onDelete = jest.fn();
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(
      <SwipeToDelete testID="row" onDelete={onDelete}>
        <Text>Draft pod</Text>
      </SwipeToDelete>,
    );
    const lastRest = () => timing.mock.calls.at(-1)?.[1].toValue;
    const action = () => screen.queryByTestId('row-delete', { includeHiddenElements: true });
    return { onDelete, timing, lastRest, action };
  };

  it('opens past halfway and deletes only when Delete is pressed', () => {
    const { onDelete, lastRest, action } = renderRow();
    expect(screen.getByText('Draft pod')).toBeOnTheScreen();
    expect(action()).toBeNull();

    drag(-60, State.END);
    expect(lastRest()).toBe(-ROW_SWIPE_ACTION_WIDTH);
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.press(action()!);
    expect(lastRest()).toBe(0);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('closes again after a short drag, and a cancelled drag keeps where it was', () => {
    const { lastRest } = renderRow();
    drag(-20, State.END);
    expect(lastRest()).toBe(0);

    drag(-80, State.END);
    drag(70, State.CANCELLED);
    expect(lastRest()).toBe(-ROW_SWIPE_ACTION_WIDTH);
  });

  it('jumps to rest for a reader who asked for less motion', () => {
    reduce.mockReturnValue(true);
    const { timing, action } = renderRow();
    drag(-60, State.END);
    expect(action()).not.toBeNull();
    expect(timing).not.toHaveBeenCalled();
  });
});

describe('RollingNumber', () => {
  const look = {
    fontSize: 16,
    fontWeight: '700' as const,
    color: '$color' as const,
    lineHeight: 22,
  };
  const digits = () => screen.queryByTestId('rolling-digits', { includeHiddenElements: true });
  const finish = () => act(() => void jest.advanceTimersByTime(motion.slide * 4));
  const renderNumber = (value: string) =>
    renderWithProviders(<RollingNumber testID="total" value={value} {...look} />);

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('rolls the digits in, then leaves the real text, and rolls again on change', () => {
    const view = renderNumber('₹499');
    expect(screen.getByTestId('total')).toHaveTextContent('₹499');
    expect(screen.getByTestId('total')).toHaveStyle({ opacity: 0 });
    expect(digits()).not.toBeNull();

    finish();
    expect(digits()).toBeNull();
    expect(screen.getByTestId('total')).toHaveStyle({ opacity: 1 });

    view.rerender(
      <TestProviders>
        <RollingNumber testID="total" value="₹1,048" {...look} />
      </TestProviders>,
    );
    expect(screen.getByTestId('total')).toHaveTextContent('₹1,048');
    expect(digits()).not.toBeNull();
    finish();
    expect(digits()).toBeNull();
  });

  it('shows the figure at once for a reader who asked for less motion', () => {
    reduce.mockReturnValue(true);
    renderNumber('₹499');
    expect(digits()).toBeNull();
    expect(screen.getByTestId('total')).toHaveStyle({ opacity: 1 });
  });
});

describe('DrawnTick', () => {
  it('is named for screen readers and draws the ring, then the tick', () => {
    const sequence = jest.spyOn(Animated, 'sequence');
    const view = renderWithProviders(<DrawnTick size={64} label="Payment successful" />);
    expect(screen.getByLabelText('Payment successful')).toBeOnTheScreen();
    expect(sequence).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('is already drawn for a reader who asked for less motion', () => {
    reduce.mockReturnValue(true);
    const sequence = jest.spyOn(Animated, 'sequence');
    renderWithProviders(<DrawnTick size={64} label="Payment successful" />);
    expect(screen.getByTestId('drawn-tick')).toBeOnTheScreen();
    expect(sequence).not.toHaveBeenCalled();
  });
});
