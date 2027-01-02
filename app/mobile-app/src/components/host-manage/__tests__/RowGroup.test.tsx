import { screen } from '@testing-library/react-native';
import { Animated, StyleSheet, Text } from 'react-native';
import { motion } from '@duncit/auth-tokens';

import { ActionRow } from '@/components/host-manage/ActionRow';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));

afterEach(() => jest.restoreAllMocks());

describe('RowGroup entrance', () => {
  const render = (props: { rise?: boolean; place?: number }) => {
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(
      <RowGroup testID="group" {...props}>
        <Text key="a">First</Text>
        {null}
        <Text key="b">Second</Text>
      </RowGroup>,
    );
    return [...new Set(timing.mock.calls.map((call) => call[1].delay))];
  };

  it('stays still unless it is asked to move', () => {
    expect(render({})).toEqual([]);
    expect(screen.getByText('Second')).toBeOnTheScreen();
  });

  it('brings its rendered rows in one after another', () => {
    expect(render({ rise: true })).toEqual([0, motion.stagger]);
    expect(screen.getByText('First')).toBeOnTheScreen();
    expect(screen.getByText('Second')).toBeOnTheScreen();
  });

  it('brings the whole card in at its place in a list of cards', () => {
    expect(render({ place: 2 })).toEqual([2 * motion.stagger]);
    expect(screen.getByTestId('group', { includeHiddenElements: true })).toBeOnTheScreen();
  });
});

describe('RowGroup bare', () => {
  it('lays its rows on the surface they sit on, with no card of its own', () => {
    renderWithProviders(
      <RowGroup testID="bare-group" bare>
        <ActionRow testID="bare-row" icon="edit" label="Edit" tint="black" onPress={jest.fn()} />
      </RowGroup>,
    );
    expect(screen.getByTestId('bare-group')).toBeOnTheScreen();
    const style = StyleSheet.flatten(screen.getByTestId('bare-row').props.style);
    expect(style.borderTopWidth ?? 0).toBe(0);
  });
});
