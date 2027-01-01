import { fireEvent, screen } from '@testing-library/react-native';

import { HowToBookLink } from '@/components/how-to-book/HowToBookLink';
import { HowToBookScreen } from '@/screens/HowToBookScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

describe('How to book a pod', () => {
  it('opens from its row', () => {
    renderWithProviders(<HowToBookLink />);
    fireEvent.press(screen.getByLabelText('How to book a pod'));
    expect(mockNavigate).toHaveBeenCalledWith('HowToBook');
  });

  it('lists the four steps', () => {
    renderWithProviders(<HowToBookScreen />);
    for (const title of ['Pick a pod', 'Book your spot', 'Get your ticket', 'Show up and enjoy']) {
      expect(screen.getByText(title)).toBeOnTheScreen();
    }
  });

  it('opens one common question at a time, and closes it again', () => {
    renderWithProviders(<HowToBookScreen />);
    expect(screen.queryByText(/only if someone fills your spot/)).toBeNull();
    fireEvent.press(screen.getByTestId('how-to-book-cancel-header'));
    expect(screen.getByText(/only if someone fills your spot/)).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('how-to-book-friend-header'));
    expect(screen.queryByText(/only if someone fills your spot/)).toBeNull();
    expect(screen.getByText(/more than one seat/)).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('how-to-book-friend-header'));
    expect(screen.queryByText(/more than one seat/)).toBeNull();
  });
});
