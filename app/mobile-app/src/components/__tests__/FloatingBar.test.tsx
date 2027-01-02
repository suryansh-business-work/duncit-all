import { Text } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { dock, spacing } from '@duncit/auth-tokens';

import { FloatingBar } from '@/components/FloatingBar';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { PosFooter } from '@/venueSmart/pos/PosPage';
import { renderWithProviders } from '@/utils/test-utils';

const rounded = { borderTopLeftRadius: dock.radius, borderBottomRightRadius: dock.radius };

describe('the floating bottom action bars', () => {
  it('draws its actions on the bottom menu’s rounded surface and reports its room', () => {
    const onLayout = jest.fn();
    renderWithProviders(
      <FloatingBar testID="bar" onLayout={onLayout}>
        <Text>Join</Text>
      </FloatingBar>,
    );
    const surface = screen.getByTestId('bar');
    expect(surface).toHaveStyle({ ...rounded, paddingTop: spacing.md });
    expect(within(surface).getByText('Join')).toBeOnTheScreen();
    const event = { nativeEvent: { layout: { height: 76 } } };
    fireEvent(surface, 'layout', event);
    expect(onLayout).toHaveBeenCalledWith(event);
  });

  it('gives a page’s pinned actions the same surface', () => {
    const onLayout = jest.fn();
    renderWithProviders(
      <PinnedBottomBar testID="pinned" onLayout={onLayout}>
        <Text>Order food</Text>
      </PinnedBottomBar>,
    );
    expect(screen.getByTestId('pinned')).toHaveStyle(rounded);
    fireEvent(screen.getByTestId('pinned'), 'layout', { nativeEvent: { layout: { height: 70 } } });
    expect(onLayout).toHaveBeenCalledTimes(1);
  });

  it('rounds the till’s action footer the same way, clear of the screen edges', () => {
    renderWithProviders(
      <PosFooter>
        <Text>Take payment</Text>
      </PosFooter>,
    );
    expect(screen.getByTestId('pos-footer')).toHaveStyle({
      ...rounded,
      marginLeft: dock.inset,
      marginRight: dock.inset,
      marginBottom: dock.gap,
    });
  });
});
