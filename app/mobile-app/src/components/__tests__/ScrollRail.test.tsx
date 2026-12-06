import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScrollRail } from '@/components/ScrollRail';
import { renderWithProviders } from '@/utils/test-utils';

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
