import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useTheme } from 'tamagui';

import { IconButton } from '@/components/mobile/IconButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from './types';

/** The magnifier in the tabs' app bar: opens the search over the CRM menu and every console's records. */
export function HeaderSearchButton() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  return (
    <IconButton
      icon={{ name: 'search' }}
      label={t('shell.chrome.openSearch')}
      color={theme.onPrimary?.val}
      onPress={() => navigation.navigate('GlobalSearch')}
      testID="header-search-open"
    />
  );
}
