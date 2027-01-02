import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { LanguageRow } from '@/components/account/LanguageRow';
import { SettingsGroup } from '@/components/account/SettingsGroup';
import { SettingsRow } from '@/components/account/SettingsRow';
import { SettingsSheetRow } from '@/components/account/SettingsSheetRow';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useLocaleStore } from '@/stores/locale.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useFeatureFlag', () => ({ useFeatureFlag: jest.fn(() => true) }));
jest.mock('@/components/account/LanguageSection', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    LANGUAGE_PREFERENCE_FLAG: 'language_preference',
    LanguageSection: () => <View testID="language-section" />,
  };
});

const mockedFlag = useFeatureFlag as jest.Mock;
const locales = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
];

beforeEach(() => {
  mockedFlag.mockReturnValue(true);
  useLocaleStore.setState({ locales: locales as never, locale: 'en' });
});

describe('SettingsGroup and SettingsRow', () => {
  it('titles a group and hides the title when there is none', () => {
    renderWithProviders(
      <>
        <SettingsGroup title="Account">
          <Text>one</Text>
        </SettingsGroup>
        <SettingsGroup>
          <Text>two</Text>
        </SettingsGroup>
      </>,
    );
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByText('two')).toBeOnTheScreen();
  });

  it('is a button named by its title, and a danger row has its own label', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <SettingsRow testID="out" icon="logout" tone="danger" title="Log out" onPress={onPress} />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('SettingsSheetRow', () => {
  it('opens its setting in a sheet and closes it again', () => {
    renderWithProviders(
      <SettingsSheetRow testID="s" icon="badge" title="Name" subtitle="On tickets" value="Riya">
        <Text>the setting</Text>
      </SettingsSheetRow>,
    );
    expect(screen.getByText('Riya')).toBeOnTheScreen();
    expect(screen.queryByText('the setting')).toBeNull();
    fireEvent.press(screen.getByTestId('s'));
    expect(screen.getByText('the setting')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('s-sheet-close'));
    expect(screen.queryByText('the setting')).toBeNull();
  });
});

describe('LanguageRow', () => {
  it('shows the current language and opens the choices', () => {
    renderWithProviders(<LanguageRow />);
    expect(screen.getByText('English')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('settings-language'));
    expect(screen.getByTestId('language-section')).toBeOnTheScreen();
  });

  it('is hidden when the flag is off', () => {
    mockedFlag.mockReturnValue(false);
    renderWithProviders(<LanguageRow />);
    expect(screen.queryByTestId('settings-language')).toBeNull();
  });

  it('is hidden when there is only one language', () => {
    useLocaleStore.setState({ locales: [locales[0]] as never });
    renderWithProviders(<LanguageRow />);
    expect(screen.queryByTestId('settings-language')).toBeNull();
  });
});
