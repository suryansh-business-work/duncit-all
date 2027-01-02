import { Text } from 'react-native';
import { screen } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { PageSwipe, TabSwipe } from '@/components/PageSwipe';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
let mockRouteNames: string[] | undefined;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    getState: () => (mockRouteNames ? { routeNames: mockRouteNames } : undefined),
  }),
}));

const drag = (
  translationX: number,
  translationY = 0,
  last: typeof State.END | typeof State.CANCELLED = State.END,
) =>
  fireGestureHandler(getByGestureTestId('page-swipe'), [
    { state: State.BEGAN, translationX: 0, translationY: 0 },
    { state: State.ACTIVE, translationX, translationY },
    { state: last, translationX, translationY },
  ]);

const renderTab = (tab: string) =>
  renderWithProviders(
    <TabSwipe tab={tab}>
      <Text>page</Text>
    </TabSwipe>,
  );

beforeEach(() => {
  mockRouteNames = ['HomeTab', 'Explore', 'Clubs', 'Venues'];
});
afterEach(() => jest.clearAllMocks());

describe('PageSwipe', () => {
  it('draws its page and reports which way a long drag went', () => {
    const onSwipe = jest.fn();
    renderWithProviders(
      <PageSwipe onSwipe={onSwipe}>
        <Text>page</Text>
      </PageSwipe>,
    );
    expect(screen.getByText('page')).toBeOnTheScreen();
    drag(-200);
    expect(onSwipe).toHaveBeenCalledWith('left');
  });

  it('ignores a short drag and one another view took over', () => {
    const onSwipe = jest.fn();
    renderWithProviders(
      <PageSwipe onSwipe={onSwipe}>
        <Text>page</Text>
      </PageSwipe>,
    );
    drag(20);
    drag(-200, 0, State.CANCELLED);
    expect(onSwipe).not.toHaveBeenCalled();
  });
});

describe('TabSwipe', () => {
  it('steps to the neighbouring tab', () => {
    renderTab('Explore');
    drag(-200);
    expect(mockNavigate).toHaveBeenCalledWith('Clubs');
  });

  it('opens the menu past the first tab', () => {
    renderTab('HomeTab');
    drag(200);
    expect(mockNavigate).toHaveBeenCalledWith('Menu');
  });

  it('opens the menu past the last tab, and goes to the cart while it is on the bar', () => {
    renderTab('Venues');
    drag(-200);
    expect(mockNavigate).toHaveBeenLastCalledWith('Menu');
    mockRouteNames = ['HomeTab', 'Explore', 'Clubs', 'Venues', 'Cart'];
    drag(-200);
    expect(mockNavigate).toHaveBeenLastCalledWith('Cart');
  });

  it('goes nowhere before the navigator has its state', () => {
    mockRouteNames = undefined;
    renderTab('HomeTab');
    drag(200);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
