import { renderHook } from '@testing-library/react-native';

// The member specifier: inside a studio app it is this app's override.
import { useBackToPosHome } from '@/venueSmart/pos/useBackToPosHome';

const mockNavigate = jest.fn();
const mockPopTo = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, popTo: mockPopTo }),
}));

it('takes the counter back to the POS tab, never to a second POS screen', () => {
  const { result } = renderHook(() => useBackToPosHome());
  result.current();
  expect(mockNavigate).toHaveBeenCalledWith('Home', { screen: 'PosTab' });
  expect(mockPopTo).not.toHaveBeenCalled();
});
