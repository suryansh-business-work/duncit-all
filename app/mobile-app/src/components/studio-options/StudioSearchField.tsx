import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** Another page's words for the same box — already translated — and its test id. */
export interface SearchFieldCopy {
  label: string;
  placeholder: string;
  clear: string;
  testID: string;
}

/** The Studio search box — the twin of mWeb's and of the Partner sidebar's "Search menu…".
 * `copy` reuses the box on another page (Venue Options > Amenities' one search). */
export function StudioSearchField({
  value,
  onChange,
  autoFocus = false,
  copy,
}: Readonly<{
  value: string;
  onChange: (value: string) => void;
  /** Opened from the header's search icon: the box takes the focus. */
  autoFocus?: boolean;
  copy?: SearchFieldCopy;
}>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const words = copy ?? {
    label: t('studioMenu.search.label'),
    placeholder: t('studioMenu.search.placeholder'),
    clear: t('studioMenu.search.clear'),
    testID: 'studio-search',
  };
  return (
    <XStack
      alignItems="center"
      gap={spacing.sm}
      height={52}
      borderWidth={1}
      borderColor="$cardBorder"
      borderRadius={radii.pill}
      backgroundColor="$surface"
      paddingHorizontal={spacing.lg}
    >
      <MaterialIcons name="search" size={18} color={muted} />
      <Input
        testID={words.testID}
        flex={1}
        borderWidth={0}
        backgroundColor="transparent"
        value={value}
        onChangeText={onChange}
        placeholder={words.placeholder}
        placeholderTextColor="$muted"
        aria-label={words.label}
        autoCapitalize="none"
        returnKeyType="search"
        // Tamagui's native Input reads `autoFocusNative` and drops the web-only `autoFocus`.
        autoFocus={autoFocus}
        autoFocusNative={autoFocus}
      />
      {value ? (
        <XStack
          testID={`${words.testID}-clear`}
          role="button"
          aria-label={words.clear}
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
