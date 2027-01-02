import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { MEDIA_SCRIM, MEDIA_SCRIM_FADE } from '@duncit/utils';

import { MediaScrim } from '../MediaScrim';

const parts = () => {
  const scrim = screen.getByTestId('scrim');
  const [fade, ground] = scrim.children as ReactTestInstance[];
  return { scrim, fade, ground };
};

it('grounds the whole block at the strength words need, behind them and out of the way of taps', () => {
  render(<MediaScrim testID="scrim" />);
  const { scrim, ground } = parts();
  expect(StyleSheet.flatten(scrim.props.style)).toMatchObject({
    top: 0,
    bottom: 0,
    zIndex: -1,
    pointerEvents: 'none',
  });
  expect(StyleSheet.flatten(ground?.props.style)).toMatchObject({
    top: 0,
    bottom: 0,
    backgroundColor: MEDIA_SCRIM.text,
  });
});

it('fades out above the block, never under its words', () => {
  render(<MediaScrim testID="scrim" />);
  const { fade, ground } = parts();
  expect(StyleSheet.flatten(fade?.props.style)).toMatchObject({
    top: -MEDIA_SCRIM_FADE,
    height: MEDIA_SCRIM_FADE,
  });
  expect(StyleSheet.flatten(ground?.props.style)).toMatchObject({
    backgroundColor: MEDIA_SCRIM.text,
  });
});
