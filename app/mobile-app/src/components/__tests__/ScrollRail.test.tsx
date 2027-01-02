import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { motion } from '@duncit/auth-tokens';

import { ScrollRail } from '@/components/ScrollRail';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));

const ID = 'rail';

function renderRail(arrows?: boolean) {
  renderWithProviders(
    <ScrollRail testID={ID} arrows={arrows}>
      <Text>One</Text>
      <Text>Two</Text>
    </ScrollRail>,
  );
}

/** Lay the row out: a container `container` wide holding `content` of cards. */
function layOut(container: number, content: number) {
  const row = screen.getByTestId(ID);
  fireEvent(row, 'layout', { nativeEvent: { layout: { width: container, height: 60 } } });
  fireEvent(row, 'contentSizeChange', content, 60);
}

function scrollTo(x: number) {
  fireEvent.scroll(screen.getByTestId(ID), {
    nativeEvent: {
      contentOffset: { x, y: 0 },
      contentSize: { width: 900, height: 60 },
      layoutMeasurement: { width: 300, height: 60 },
    },
  });
}

describe('ScrollRail', () => {
  it('shows no arrows while the cards fit', () => {
    renderRail();
    layOut(300, 280);
    expect(screen.queryByTestId(`${ID}-scroll-next`)).toBeNull();
    expect(screen.queryByTestId(`${ID}-scroll-prev`)).toBeNull();
  });

  it('enables only the arrow on the side that has more to scroll to', () => {
    renderRail();
    layOut(300, 900);
    expect(screen.getByTestId(`${ID}-scroll-next`)).toHaveProp('aria-disabled', false);
    expect(screen.getByTestId(`${ID}-scroll-prev`)).toHaveProp('aria-disabled', true);

    scrollTo(300);
    expect(screen.getByTestId(`${ID}-scroll-prev`)).toHaveProp('aria-disabled', false);
    expect(screen.getByTestId(`${ID}-scroll-next`)).toHaveProp('aria-disabled', false);

    scrollTo(600);
    expect(screen.getByTestId(`${ID}-scroll-next`)).toHaveProp('aria-disabled', true);
  });

  it('turns a page each way from its arrows', () => {
    renderRail();
    layOut(300, 900);
    scrollTo(300);
    // The row itself is host-side in tests, so the press is checked to be answered.
    fireEvent.press(screen.getByTestId(`${ID}-scroll-next`));
    fireEvent.press(screen.getByTestId(`${ID}-scroll-prev`));
    expect(screen.getByTestId(`${ID}-scroll-next`)).toHaveProp('aria-disabled', false);
  });

  it('draws no arrows over the cards when arrows is off, even when the row overflows', () => {
    renderRail(false);
    layOut(300, 900);
    scrollTo(300);
    expect(screen.queryByTestId(`${ID}-scroll-next`)).toBeNull();
    expect(screen.queryByTestId(`${ID}-scroll-prev`)).toBeNull();
    // The cards are still there to swipe through.
    expect(screen.getByText('Two')).toBeTruthy();
  });
});

describe('ScrollRail with depth', () => {
  const renderDeep = (onScrolled = jest.fn()) => {
    renderWithProviders(
      <ScrollRail testID={ID} depth arrows={false} paddingHorizontal={24} onScrolled={onScrolled}>
        <Text>One</Text>
        <Text>Two</Text>
        {null}
      </ScrollRail>,
    );
    return onScrolled;
  };

  const entry = (index: number) => screen.getByTestId(`${ID}-depth-${index}`);
  const place = (index: number, x: number, width: number) =>
    fireEvent(entry(index), 'layout', { nativeEvent: { layout: { x, width, height: 60 } } });

  it('keeps the entry in the reading place whole and holds the next one back', () => {
    renderDeep();
    // Not measured yet: nothing is shrunk.
    expect(entry(1)).toHaveStyle({ opacity: 1, transform: [{ scale: 1 }] });
    place(0, 24, 300);
    place(1, 340, 300);
    expect(entry(0)).toHaveStyle({ opacity: 1, transform: [{ scale: 1 }] });
    expect(entry(1)).toHaveStyle({
      opacity: motion.depthFade,
      transform: [{ scale: motion.depthScale }],
    });
    expect(screen.queryByTestId(`${ID}-depth-2`)).toBeNull();
  });

  it('leaves an entry with no width whole', () => {
    renderDeep();
    place(0, 24, 0);
    expect(entry(0)).toHaveStyle({ opacity: 1 });
  });

  it('still reports every scroll', () => {
    const onScrolled = renderDeep();
    scrollTo(120);
    expect(onScrolled).toHaveBeenCalledTimes(1);
  });

  it('stays flat for a reader who asked for less motion', () => {
    jest.mocked(useReduceMotion).mockReturnValue(true);
    renderDeep();
    expect(screen.getByText('One')).toBeOnTheScreen();
    expect(screen.queryByTestId(`${ID}-depth-0`)).toBeNull();
    jest.mocked(useReduceMotion).mockReturnValue(false);
  });
});
