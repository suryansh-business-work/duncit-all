import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import { CategoryTile } from '@/components/create-pod/steps/CategoryTile';
import type { CreatePodHostCategory } from '@/components/create-pod/create-pod.types';
import { renderWithProviders } from '@/utils/test-utils';

const yoga: CreatePodHostCategory = {
  super_category_id: 'sup',
  category_id: 'cat',
  sub_category_id: 'sub',
  super_category_name: 'Wellness',
  category_name: 'Fitness',
  sub_category_name: 'Yoga',
};

function renderTile(
  props: Readonly<{ selected?: boolean; clubCount?: number; onPick?: () => void }>,
) {
  const onPick = props.onPick ?? jest.fn();
  renderWithProviders(
    <CategoryTile
      category={yoga}
      icon=""
      selected={props.selected ?? false}
      clubCount={props.clubCount ?? 3}
      testID="tile"
      onPick={onPick}
    />,
  );
  return { tile: screen.getByTestId('tile'), onPick };
}

const fillOf = (node: ReactTestInstance) => StyleSheet.flatten(node.props.style)?.backgroundColor;

describe('CategoryTile', () => {
  it('names the sub-category and its club count, and picks it on press', () => {
    const { tile, onPick } = renderTile({ clubCount: 3 });
    expect(tile.props['aria-label']).toBe('Yoga, 3 clubs');
    expect(tile.props.accessibilityState).toEqual({ checked: false, disabled: false });
    expect(screen.queryByTestId('tile-check')).toBeNull();
    fireEvent.press(tile);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('shows a picked tile in the accent with a check, on a fill unlike an unpicked one', () => {
    const { tile: plain } = renderTile({ selected: false });
    const plainFill = fillOf(plain);
    screen.unmount();
    const { tile } = renderTile({ selected: true });
    expect(tile.props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(screen.getByTestId('tile-check')).toBeOnTheScreen();
    expect(fillOf(tile)).toBeTruthy();
    expect(fillOf(tile)).not.toBe('transparent');
    expect(fillOf(tile)).not.toBe(plainFill);
  });

  it('keeps a tile with no club here readable on a see-through dashed outline, and ignores presses', () => {
    const { tile, onPick } = renderTile({ clubCount: 0 });
    expect(tile.props['aria-label']).toBe('Yoga, No clubs here yet');
    expect(tile.props.accessibilityState).toEqual({ checked: false, disabled: true });
    expect(tile).toHaveStyle({ backgroundColor: 'transparent', borderStyle: 'dashed' });
    fireEvent.press(tile);
    expect(onPick).not.toHaveBeenCalled();
  });
});
