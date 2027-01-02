import { fireEvent, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { Text } from 'tamagui';
import { motion } from '@duncit/auth-tokens';
import { PRESS } from '@duncit/buttons-native';

import { PressScale, pressedOpacityStyle } from '@/animations/PressScale';
import { Reveal } from '@/animations/Reveal';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));

describe('Reveal', () => {
  it('renders children inside the animated entry view', () => {
    renderWithProviders(
      <Reveal testID="reveal-plain">
        <Text>revealed</Text>
      </Reveal>,
    );
    expect(screen.getByTestId('reveal-plain')).toBeOnTheScreen();
    expect(screen.getByText('revealed')).toBeOnTheScreen();
  });

  it('supports the staggered card variant (index + scale)', () => {
    renderWithProviders(
      <Reveal testID="reveal-card" index={3} scale>
        <Text>card</Text>
      </Reveal>,
    );
    expect(screen.getByTestId('reveal-card')).toBeOnTheScreen();
    expect(screen.getByText('card')).toBeOnTheScreen();
  });
});

describe('Reveal entrance', () => {
  const entrance = (enter: number) =>
    renderWithProviders(
      <Reveal testID="reveal-enter" enter={enter}>
        <Text>here</Text>
      </Reveal>,
    );

  it.each([
    [0, 0],
    [2, 2 * motion.stagger],
    [40, 5 * motion.stagger],
  ])('starts place %s after its turn, on the native driver', (enter, delay) => {
    const timing = jest.spyOn(Animated, 'timing');
    entrance(enter);
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: motion.base, delay, useNativeDriver: true }),
    );
    expect(screen.getByText('here', { includeHiddenElements: true })).toBeOnTheScreen();
    timing.mockRestore();
  });

  it('is just there for a reader who asked for less motion', () => {
    jest.mocked(useReduceMotion).mockReturnValueOnce(true);
    const timing = jest.spyOn(Animated, 'timing');
    entrance(0);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.getByText('here')).toBeVisible();
    timing.mockRestore();
  });
});

describe('Reveal for less motion', () => {
  it('shows an entering piece in place, in the same view it would have risen in', () => {
    jest.mocked(useReduceMotion).mockReturnValueOnce(true);
    renderWithProviders(
      <Reveal testID="reveal-still" enter={1}>
        <Text>still</Text>
      </Reveal>,
    );
    expect(screen.getByTestId('reveal-still')).toHaveStyle({
      opacity: 1,
      transform: [{ translateY: 0 }],
    });
  });
});

describe('PressScale', () => {
  it('fires onPress', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <PressScale testID="press-scale" accessibilityLabel="Do it" onPress={onPress}>
        <Text>tap</Text>
      </PressScale>,
    );
    fireEvent.press(screen.getByTestId('press-scale'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('dims and compresses with the shared PRESS.control treatment only while pressed', () => {
    expect(PRESS.control.opacity).toBeLessThan(1);
    expect(PRESS.control.scale).toBeLessThan(1);
    const base = { padding: 4 };
    expect(pressedOpacityStyle(base, true)).toEqual([
      base,
      { opacity: PRESS.control.opacity, transform: [{ scale: PRESS.control.scale }] },
    ]);
    expect(pressedOpacityStyle(base, false)).toEqual([base, { opacity: 1 }]);
  });

  it('ignores presses when disabled', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <PressScale testID="press-disabled" disabled onPress={onPress}>
        <Text>no</Text>
      </PressScale>,
    );
    fireEvent.press(screen.getByTestId('press-disabled'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('renders without an onPress handler', () => {
    renderWithProviders(
      <PressScale testID="press-bare">
        <Text>bare</Text>
      </PressScale>,
    );
    const target = screen.getByTestId('press-bare');
    fireEvent(target, 'pressIn');
    fireEvent(target, 'pressOut');
    expect(target).toBeOnTheScreen();
  });
});
