import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithTheme } from '@/test-utils';
import { HeaderSearchButton } from '../HeaderSearchButton';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

describe('HeaderSearchButton', () => {
  it('is a labelled button in the app bar that opens the search screen', async () => {
    renderWithTheme(<HeaderSearchButton />);
    const button = await screen.findByTestId('header-search-open');
    expect(button.props.accessibilityLabel ?? button.props['aria-label']).toBe('open search');
    fireEvent.press(button);
    expect(mockNavigate).toHaveBeenCalledWith('GlobalSearch');
  });
});
