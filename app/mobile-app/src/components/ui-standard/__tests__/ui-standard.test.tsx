import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import {
  AIRY_SPACE,
  PhotoTile,
  SIDE_PAD,
  SquareTile,
  STATE_PAD,
  UI_RADIUS,
  UI_SIZE,
  UI_SPACE,
} from '@/components/ui-standard';
import { SectionHeader } from '@/components/SectionHeader';
import { renderWithProviders } from '@/utils/test-utils';

describe('the Home standard measurements', () => {
  it('keeps the mockup grid: 15 gutter, 20 between sections, 12 in a cluster, 44px taps', () => {
    expect(UI_SPACE).toMatchObject({ gutter: 15, section: 20, cluster: 12, inner: 12, tight: 8 });
    expect(UI_RADIUS).toMatchObject({ tile: 16, card: 20, pill: 999 });
    expect(UI_SIZE.cta).toBeGreaterThanOrEqual(40);
    expect(UI_SIZE.iconButton).toBeGreaterThanOrEqual(44);
    expect(UI_SIZE.control).toBe(56);
  });

  it('keeps every airy step on the 8px grid', () => {
    // The page gutter is the token's 15px; every other step stays on the 8px grid.
    const { gutter, ...steps } = AIRY_SPACE;
    expect(gutter).toBe(15);
    expect(steps.section).toBe(24);
    for (const step of Object.values(steps)) expect(step % 8).toBe(0);
  });

  it('caps a screen state and a page line at the 15px side gap', () => {
    expect(STATE_PAD).toEqual({ padding: 24, paddingHorizontal: 15 });
    expect(SIDE_PAD).toEqual({ paddingHorizontal: 15 });
  });
});

describe('SquareTile', () => {
  it('is a toggle that says whether it is chosen, and chooses on press', () => {
    const onPress = jest.fn();
    const { rerender } = renderWithProviders(
      <SquareTile
        testID="tile"
        label="Games"
        icon={<Text>i</Text>}
        selected={false}
        onPress={onPress}
      />,
    );
    const tile = screen.getByRole('button', { name: 'Games' });
    expect(tile.props['aria-pressed']).toBe(false);
    fireEvent.press(tile);
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(
      <SquareTile testID="tile" label="Games" icon={<Text>i</Text>} selected onPress={onPress} />,
    );
    expect(screen.getByRole('button', { name: 'Games' }).props['aria-pressed']).toBe(true);
  });
});

describe('PhotoTile', () => {
  it('is one button named by its label', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <PhotoTile
        testID="tile"
        label="Pods on map"
        icon="map"
        image={{ uri: 'https://ik.imagekit.io/d/map.jpg' }}
        onPress={onPress}
      />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Pods on map' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('SectionHeader in the standard', () => {
  it('titles the section and opens it from "See all", named for the screen reader', () => {
    const onAction = jest.fn();
    renderWithProviders(
      <SectionHeader
        testID="sec"
        title="Previous Pods"
        actionLabel="See all"
        onAction={onAction}
        actionTestID="sec-all"
      />,
    );
    expect(screen.getByRole('heading', { name: 'Previous Pods' })).toBeOnTheScreen();
    const action = screen.getByRole('button', { name: 'See all' });
    fireEvent.press(action);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
