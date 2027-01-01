import { Text } from 'react-native';
import { screen } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { screenLayout, tabScreenLayout } from '@/navigation/screenLayout';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    addListener: () => () => undefined,
    getState: () => ({
      index: 0,
      routes: [{ key: 'clubs-1' }],
      routeNames: ['HomeTab', 'Explore', 'Clubs', 'Venues'],
    }),
  }),
  useRoute: () => ({ key: 'clubs-1', name: 'Clubs' }),
}));

afterEach(() => jest.clearAllMocks());

const page = { children: <Text>the page</Text>, route: { name: 'Clubs' } };

describe('screen layouts', () => {
  it('draws a stack screen without a tab swipe', () => {
    renderWithProviders(screenLayout(page));
    expect(screen.getByText('the page')).toBeOnTheScreen();
    expect(() => getByGestureTestId('page-swipe')).toThrow();
  });

  it('lets a tab page be swiped to the next tab', () => {
    renderWithProviders(tabScreenLayout(page));
    expect(screen.getByText('the page')).toBeOnTheScreen();
    fireGestureHandler(getByGestureTestId('page-swipe'), [
      { state: State.BEGAN, translationX: 0, translationY: 0 },
      { state: State.ACTIVE, translationX: -200, translationY: 0 },
      { state: State.END, translationX: -200, translationY: 0 },
    ]);
    expect(mockNavigate).toHaveBeenCalledWith('Venues');
  });
});
