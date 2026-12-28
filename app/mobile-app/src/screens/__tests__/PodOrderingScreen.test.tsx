import { fireEvent, screen, within } from '@testing-library/react-native';

import { CoinTerms } from '@/components/duncit-coin/CoinTerms';
import { PodOrderingLink } from '@/components/pod-ordering/PodOrderingLink';
import { PodOrderingScreen } from '@/screens/PodOrderingScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

describe('How pods are ordered', () => {
  it('opens from a list', () => {
    renderWithProviders(<PodOrderingLink />);
    fireEvent.press(screen.getByTestId('pod-ordering-link'));
    expect(mockNavigate).toHaveBeenCalledWith('PodOrdering');
  });

  it('numbers the reasons of each list, the strongest first', () => {
    renderWithProviders(<PodOrderingScreen />);
    const search = within(screen.getByTestId('pod-ordering-search'));
    expect(search.getByText('1.')).toBeOnTheScreen();
    expect(search.getByText(/^Clubs with a pod in the next 7 days/)).toBeOnTheScreen();
    expect(within(screen.getByTestId('pod-ordering-ads')).getByText(/Sponsored/)).toBeOnTheScreen();
  });
});

describe('CoinTerms', () => {
  it('explains the round-up at checkout, and who gives the coins on the coin page', () => {
    const view = renderWithProviders(<CoinTerms place="checkout" />);
    expect(screen.getByText(/next whole rupee/)).toBeOnTheScreen();
    expect(screen.queryByText(/Duncit gives you/)).toBeNull();
    view.unmount();
    renderWithProviders(<CoinTerms place="coinPage" />);
    expect(screen.getByText(/Duncit gives you these coins/)).toBeOnTheScreen();
  });
});
