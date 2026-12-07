import { render } from '@testing-library/react-native';

import { OpenAccountTab, OpenStudioTab, openTab } from '../openTab';

const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ replace: mockReplace }),
}));

beforeEach(() => mockReplace.mockClear());

it('steps straight into the Studio tab and renders nothing', () => {
  const { toJSON } = render(<OpenStudioTab />);
  expect(mockReplace).toHaveBeenCalledWith('Home', { screen: 'StudioTab' });
  expect(toJSON()).toBeNull();
});

it('opens the Account tab for the header avatar', () => {
  render(<OpenAccountTab />);
  expect(mockReplace).toHaveBeenCalledWith('Home', { screen: 'AccountTab' });
});

it('names each opener after its tab', () => {
  expect(openTab('HomeTab').displayName).toBe('OpenTab(HomeTab)');
});
