import { MaterialIcons } from '@expo/vector-icons';
import { Input, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  testID: string;
  /** What is being searched, for the placeholder. */
  label: string;
  value: string;
  onChange: (query: string) => void;
}

/** The search pill at the top of a select sheet. */
export function SelectSearchBox({ testID, label, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={8}
      height={48}
      paddingHorizontal={16}
      borderRadius={999}
      backgroundColor="$soft"
    >
      <MaterialIcons name="search" size={20} color={muted} />
      <Input
        testID={testID}
        aria-label={t('mweb.common.search')}
        flex={1}
        unstyled
        value={value}
        onChangeText={onChange}
        placeholder={`Search ${label.toLowerCase()}`}
        placeholderTextColor="$muted"
        fontSize={15}
        color="$color"
      />
    </XStack>
  );
}
