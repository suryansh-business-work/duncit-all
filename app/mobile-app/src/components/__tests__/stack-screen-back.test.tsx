import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { StackScreen } from '@/components/StackScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockGoBack = jest.fn();
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/hooks/useGoBack', () => ({ useGoBack: () => mockGoBack }));
jest.mock('@/components/AppHeader', () => ({ AppHeader: () => null }));

const mount = (onBack?: () => void) =>
  renderWithProviders(
    <StackScreen title="Groups" testID="page" onBack={onBack}>
      <Text>body</Text>
    </StackScreen>,
  );

beforeEach(() => jest.clearAllMocks());

describe('StackScreen back arrow', () => {
  it('leaves the screen when the screen has no pages of its own', () => {
    mount();
    fireEvent.press(screen.getByTestId('page-back'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('steps out of the screen’s own page instead when told to', () => {
    const onBack = jest.fn();
    mount(onBack);
    fireEvent.press(screen.getByTestId('page-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockGoBack).not.toHaveBeenCalled();
  });
});
