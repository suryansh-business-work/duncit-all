import { Animated, StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import type { GiftCardTheme } from '@/utils/gift-cards';
import { renderWithProviders } from '@/utils/test-utils';

import { GiftCardVisual } from '../GiftCardVisual';

const theme = {
  scope_type: 'CATEGORY',
  scope_name: 'Sports',
  scope_category_id: 'spo',
  design_name: '',
} as unknown as GiftCardTheme;

const show = (over: Partial<React.ComponentProps<typeof GiftCardVisual>> = {}) =>
  renderWithProviders(
    <GiftCardVisual
      theme={theme}
      imageUrl=""
      amountLabel="₹500"
      code="ABCD-1234"
      caption="For any pod"
      testID="card"
      {...over}
    />,
  );

const colour = (text: string) =>
  StyleSheet.flatten(screen.getAllByText(text)[0]!.props.style).color;

it('writes every line in full white over artwork, where a softer white would not read', () => {
  show({ artworkFrontUrl: 'https://cdn.duncit.test/front.jpg' });
  expect(screen.getByLabelText('Front of the gift card')).toBeTruthy();
  expect(colour('ABCD-1234')).toBe('#ffffff');
  expect(colour('For any pod')).toBe('#ffffff');
});

it('goes back to its own colours when the artwork cannot load', () => {
  show({ artworkFrontUrl: 'https://cdn.duncit.test/gone.jpg' });
  fireEvent(screen.getByLabelText('Front of the gift card'), 'error');
  expect(screen.queryByLabelText('Front of the gift card')).toBeNull();
  expect(colour('ABCD-1234')).toBe('rgba(255,255,255,0.85)');
});

it('drops the category icon when it cannot load, and keeps the card', () => {
  const { UNSAFE_root } = show({ imageUrl: 'https://cdn.duncit.test/icon.png' });
  const icons = () =>
    UNSAFE_root.findAll(
      (node) => node.props.source?.uri === 'https://cdn.duncit.test/icon.png' && node.props.onError,
    );
  const [icon] = icons();
  fireEvent(icon!, 'error');
  expect(icons()).toHaveLength(0);
  expect(screen.getByText('₹500')).toBeTruthy();
});

it('turns over when it has a back, and offers no turn inside a picker tile', () => {
  const both = {
    artworkFrontUrl: 'https://cdn.duncit.test/front.jpg',
    artworkBackUrl: 'https://cdn.duncit.test/back.jpg',
  };
  const { unmount } = show(both);
  expect(screen.getByLabelText('Back of the gift card')).toBeTruthy();
  const turn = jest.spyOn(Animated, 'timing');
  fireEvent.press(screen.getByRole('button'));
  fireEvent.press(screen.getByRole('button'));
  expect(turn.mock.calls.map(([, to]) => to.toValue)).toEqual([1, 0]);
  turn.mockRestore();
  unmount();
  show({ ...both, compact: true });
  expect(screen.queryByRole('button')).toBeNull();
});
