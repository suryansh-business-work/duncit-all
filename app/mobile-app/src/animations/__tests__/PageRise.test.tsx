import { screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { Text } from 'tamagui';

import { PageRise } from '@/animations/PageRise';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { StackScreen } from '@/components/StackScreen';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
}));

const reduce = jest.mocked(useReduceMotion);
const body = <Text>Page body</Text>;

/** The delays of the entrances that started while `ui` mounted. */
const entrances = (ui: React.ReactElement) => {
  const timing = jest.spyOn(Animated, 'timing');
  renderWithProviders(ui);
  return timing.mock.calls.map(([, config]) => config.delay);
};

beforeEach(() => reduce.mockReturnValue(false));
afterEach(() => jest.restoreAllMocks());

describe('PageRise', () => {
  it('brings the whole page in once, as it arrives', () => {
    expect(entrances(<PageRise>{body}</PageRise>)).toEqual([0]);
    expect(screen.getByText('Page body')).toBeOnTheScreen();
  });

  it('shows the page at once to a reader who asked for less motion', () => {
    reduce.mockReturnValue(true);
    expect(entrances(<PageRise>{body}</PageRise>)).toEqual([]);
    expect(screen.getByText('Page body')).toBeOnTheScreen();
  });

  it('rises the body of a screen only when asked', () => {
    expect(entrances(<KeyboardScreen>{body}</KeyboardScreen>)).toEqual([]);
    expect(entrances(<KeyboardScreen rise>{body}</KeyboardScreen>)).toEqual([0]);
  });

  it('rises every pushed screen’s body under its still header', () => {
    expect(
      entrances(
        <StackScreen title="Wallet" testID="page">
          {body}
        </StackScreen>,
      ),
    ).toEqual([0]);
    expect(screen.getByTestId('page-title')).toHaveTextContent('Wallet');
  });
});
