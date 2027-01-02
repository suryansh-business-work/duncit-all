import { useEffect } from 'react';
import { screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { Text } from 'tamagui';
import { motion } from '@duncit/auth-tokens';

import { RiseStack } from '@/animations/RiseStack';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));

afterEach(() => jest.restoreAllMocks());

const friendsMounted = jest.fn();
function Friends() {
  useEffect(() => friendsMounted(), []);
  return <Text>Friends</Text>;
}

const page = (notice: boolean) => (
  <RiseStack testID="stack">
    <Text>Code</Text>
    {notice ? <Text>Copied</Text> : null}
    <Friends />
  </RiseStack>
);

describe('RiseStack', () => {
  it('rises each section that is there in its turn, with no place for a missing one', () => {
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(page(false));
    expect(screen.getByText('Code')).toBeOnTheScreen();
    expect(screen.getByText('Friends')).toBeOnTheScreen();
    expect(timing.mock.calls.map(([, config]) => config.delay)).toEqual([0, motion.stagger]);
  });

  it('brings in a section that appears later without remounting its neighbours', () => {
    friendsMounted.mockClear();
    const view = renderWithProviders(page(false));
    view.rerender(page(true));
    expect(screen.getByText('Copied')).toBeOnTheScreen();
    expect(friendsMounted).toHaveBeenCalledTimes(1);
  });
});
