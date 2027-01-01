import { fireEvent, screen, within } from '@testing-library/react-native';

import { CoinTerms } from '@/components/duncit-coin/CoinTerms';
import { PodOrderingInfo } from '@/components/pod-ordering/PodOrderingInfo';
import { PodOrderingScreen } from '@/screens/PodOrderingScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

beforeEach(() => mockNavigate.mockClear());

const openSheet = () => fireEvent.press(screen.getByTestId('pod-ordering-info'));

describe('the ⓘ beside a list', () => {
  it('asks why these pods come first and answers with three reasons', () => {
    renderWithProviders(<PodOrderingInfo list="pods" />);
    expect(screen.queryByText('Your city and filters')).toBeNull();
    fireEvent.press(screen.getByLabelText('Why these pods first?'));
    expect(screen.getByText('Only upcoming pods that match them')).toBeOnTheScreen();
    expect(screen.getByText('Soonest first')).toBeOnTheScreen();
    expect(screen.getByText('Ads never jump the line')).toBeOnTheScreen();
  });

  it('asks about results where the list holds results', () => {
    renderWithProviders(<PodOrderingInfo list="search" />);
    openSheet();
    expect(screen.getByText('Why these results first?')).toBeOnTheScreen();
    expect(screen.getByText(/more followers/)).toBeOnTheScreen();
  });

  it('opens the full screen from the sheet, closing it behind', () => {
    renderWithProviders(<PodOrderingInfo list="shop" />);
    openSheet();
    fireEvent.press(screen.getByTestId('pod-ordering-see-all'));
    expect(mockNavigate).toHaveBeenCalledWith('PodOrdering');
    expect(screen.queryByText('Why these products first?')).toBeNull();
  });

  it('closes on the cross without leaving the list', () => {
    renderWithProviders(<PodOrderingInfo list="previous" />);
    openSheet();
    expect(screen.getByText('Latest first')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('pod-ordering-sheet-close'));
    expect(screen.queryByText('Latest first')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe('What you see first', () => {
  it('starts with the Home pods open and opens one list at a time', () => {
    renderWithProviders(<PodOrderingScreen />);
    expect(screen.getByText('What you see first')).toBeOnTheScreen();
    expect(screen.getByText(/starts soonest comes first/)).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('pod-ordering-search-header'));
    const search = within(screen.getByTestId('pod-ordering-search'));
    expect(search.getByText('1')).toBeOnTheScreen();
    expect(search.getByText(/^Clubs with a pod in the next 7 days/)).toBeOnTheScreen();
    expect(screen.queryByText(/starts soonest comes first/)).toBeNull();

    fireEvent.press(screen.getByTestId('pod-ordering-search-header'));
    expect(screen.queryByText(/^Clubs with a pod in the next 7 days/)).toBeNull();
  });

  it('keeps the promise about ads on screen', () => {
    renderWithProviders(<PodOrderingScreen />);
    const ads = within(screen.getByTestId('pod-ordering-ads'));
    expect(ads.getByText('Ads are always marked')).toBeOnTheScreen();
    expect(ads.getByText(/Sponsored/)).toBeOnTheScreen();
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
