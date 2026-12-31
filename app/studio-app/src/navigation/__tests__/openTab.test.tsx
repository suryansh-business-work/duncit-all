import { render } from '@testing-library/react-native';

import { STUDIO_VARIANTS, type StudioVariant } from '@/studio/variant/studioVariants';

import { OpenAccountTab, OpenStudioTab, openTab } from '../openTab';

const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ replace: mockReplace }),
}));
let mockStudio: StudioVariant = STUDIO_VARIANTS.venue;
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));

beforeEach(() => {
  mockReplace.mockClear();
  mockStudio = STUDIO_VARIANTS.venue;
});

it('steps straight into the Studio tab and renders nothing', () => {
  const { toJSON } = render(<OpenStudioTab />);
  expect(mockReplace).toHaveBeenCalledWith('Home', { screen: 'StudioTab' });
  expect(toJSON()).toBeNull();
});

it('opens the Account tab for the header avatar', () => {
  render(<OpenAccountTab />);
  expect(mockReplace).toHaveBeenCalledWith('Home', { screen: 'AccountTab' });
});

it('opens the Dashboard in an app without a Studio tab (Gig Jobs)', () => {
  mockStudio = STUDIO_VARIANTS.gig;
  render(<OpenStudioTab />);
  expect(mockReplace).toHaveBeenCalledWith('Home', { screen: 'HomeTab' });
});

it('names each opener after its tab', () => {
  expect(openTab('HomeTab').displayName).toBe('OpenTab(HomeTab)');
});
