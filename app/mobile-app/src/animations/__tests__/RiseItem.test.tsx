import { screen } from '@testing-library/react-native';
import { Animated, Text } from 'react-native';
import { motion } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));
const reduce = jest.mocked(useReduceMotion);

beforeEach(() => reduce.mockReturnValue(false));
afterEach(() => jest.restoreAllMocks());

describe('RiseItem', () => {
  const render = (index: number) => {
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(
      <RiseItem index={index}>
        <Text>Entry</Text>
      </RiseItem>,
    );
    return timing;
  };

  it('rises in its turn, on the native driver', () => {
    const timing = render(2);
    expect(screen.getByText('Entry')).toBeOnTheScreen();
    expect(timing.mock.calls.at(-1)?.[1]).toMatchObject({
      delay: 2 * motion.stagger,
      useNativeDriver: true,
    });
  });

  it('is just there past the first screenful', () => {
    const timing = render(6);
    expect(screen.getByText('Entry')).toBeOnTheScreen();
    expect(timing).not.toHaveBeenCalled();
  });

  it('stays still when the reader asked for less motion', () => {
    reduce.mockReturnValue(true);
    const timing = render(0);
    expect(screen.getByText('Entry')).toBeOnTheScreen();
    expect(timing).not.toHaveBeenCalled();
  });
});
