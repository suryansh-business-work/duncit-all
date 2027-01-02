import { screen } from '@testing-library/react-native';
import { Animated, Text } from 'react-native';
import { motion } from '@duncit/auth-tokens';

import { FanItem } from '@/components/details/AttendeesSection/FanItem';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));

afterEach(() => jest.restoreAllMocks());

const face = (raised?: boolean) =>
  renderWithProviders(
    <FanItem from={-52} overlap={-10} raised={raised}>
      <Text>PS</Text>
    </FanItem>,
  );

describe('FanItem', () => {
  it('fans the face out on the native driver', () => {
    const timing = jest.spyOn(Animated, 'timing');
    face(true).unmount();
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: motion.slide, useNativeDriver: true }),
    );
  });

  it('is already in place for a reader who asked for less motion', () => {
    jest.mocked(useReduceMotion).mockReturnValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    face();
    expect(screen.getByText('PS', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(timing).not.toHaveBeenCalled();
  });
});
