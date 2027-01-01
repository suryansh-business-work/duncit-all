import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { dock, motion } from '@duncit/auth-tokens';

import { FloatingDock } from '@/components/BottomNav/FloatingDock';
import { renderWithProviders } from '@/utils/test-utils';
import { useThemeColors } from '@/hooks/useThemeColors';

jest.mock('@/hooks/useThemeColors', () => ({ useThemeColors: jest.fn() }));

const layout = (width: number) =>
  fireEvent(screen.getByTestId('bar'), 'layout', { nativeEvent: { layout: { width } } });

const draw = (index: number) =>
  renderWithProviders(
    <FloatingDock testID="bar" index={index} count={4}>
      <Text>tabs</Text>
    </FloatingDock>,
  );

const highlight = () => screen.queryByTestId('bar-highlight');

const theme = (background: string) =>
  jest.mocked(useThemeColors).mockReturnValue({ accent: '#ff0000', background } as never);

beforeEach(() => {
  theme('#ffffff');
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

describe('FloatingDock', () => {
  it('shares the room inside the bar between the tabs once it is measured', () => {
    draw(1);
    expect(highlight()).toBeNull();

    layout(340);

    expect(highlight()).toHaveStyle({ width: (340 - dock.padding * 2) / 4 });
  });

  it('re-shares the room when a tab appears without the bar laying out again', () => {
    const view = draw(0);
    layout(340);
    view.rerender(
      <FloatingDock testID="bar" index={0} count={5}>
        <Text>tabs</Text>
      </FloatingDock>,
    );
    expect(highlight()).toHaveStyle({ width: (340 - dock.padding * 2) / 5 });
  });

  it.each([
    ['#ffffff', dock.pillAlphaLight],
    ['#101010', dock.pillAlphaDark],
  ])('tints the highlight for a %s ground', (background, alpha) => {
    theme(background);
    draw(0);
    layout(340);
    expect(highlight()).toHaveStyle({ backgroundColor: `rgba(255, 0, 0, ${alpha})` });
  });

  it('highlights nothing when no tab is open', () => {
    draw(-1);
    layout(340);
    expect(highlight()).toBeNull();
  });

  it('draws no highlight on a bar too narrow to measure', () => {
    draw(0);
    layout(0);
    expect(highlight()).toBeNull();
  });

  it('slides with the spring, and jumps for a reader who asked for less motion', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    draw(2);
    layout(340);
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 2, duration: motion.slide, useNativeDriver: true }),
    );

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    draw(3);
    layout(340);
    await act(() => Promise.resolve());

    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 3, duration: 0 }),
    );
  });
});
