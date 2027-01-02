import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  query: string;
  onChange: (value: string) => void;
}

/** The filled search field under the header; an X clears what was typed. RN
 * twin of mWeb's ShopSearch. */
export function ShopSearch({ query, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack
      testID="shop-search"
      alignItems="center"
      gap={10}
      height={48}
      marginHorizontal={spacing.screen}
      marginVertical={4}
      paddingHorizontal={14}
      borderRadius={14}
      backgroundColor="$soft"
    >
      <MaterialIcons name="search" size={22} color={muted} />
      <Input
        testID="shop-search-input"
        aria-label={t('mweb.shop.searchProducts')}
        flex={1}
        unstyled
        value={query}
        onChangeText={onChange}
        placeholder={t('mweb.shop.searchHint')}
        placeholderTextColor="$muted"
        color="$color"
        fontSize={15}
        fontWeight={query ? '700' : '500'}
        returnKeyType="search"
      />
      {query === '' ? null : (
        <XStack
          testID="shop-search-clear"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.shop.clearSearch')}
          onPress={() => onChange('')}
          width={32}
          height={32}
          hitSlop={6}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          pressStyle={PRESS_STYLE.control}
        >
          <MaterialIcons name="close" size={20} color={muted} />
        </XStack>
      )}
    </XStack>
  );
}
