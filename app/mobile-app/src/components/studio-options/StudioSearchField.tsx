import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The Studio search box — the twin of mWeb's and of the Partner sidebar's "Search menu…". */
export function StudioSearchField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (value: string) => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={8}
      borderWidth={1}
      borderColor="$inputBorder"
      borderRadius={12}
      paddingHorizontal={12}
    >
      <MaterialIcons name="search" size={18} color={muted} />
      <Input
        testID="studio-search"
        flex={1}
        borderWidth={0}
        backgroundColor="transparent"
        value={value}
        onChangeText={onChange}
        placeholder={t('studioMenu.search.placeholder')}
        aria-label={t('studioMenu.search.label')}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {value ? (
        <XStack
          testID="studio-search-clear"
          role="button"
          aria-label={t('studioMenu.search.clear')}
          tabIndex={0}
          onPress={() => onChange('')}
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="close" size={18} color={muted} />
        </XStack>
      ) : null}
    </XStack>
  );
}
