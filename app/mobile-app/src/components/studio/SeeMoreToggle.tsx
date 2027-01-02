import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface SeeMoreToggleProps {
  open: boolean;
  onToggle: () => void;
  testID: string;
  /** The line sits in the middle, its chevron ahead of the words. */
  centered?: boolean;
}

/**
 * The "See more" / "See less" line under a dashboard's four key tiles. It says
 * whether the fold is open to a screen reader as well (`aria-expanded`). The
 * MUI twin is `SeeMoreFold` in @duncit/ui; both read `studioMenu.seeMore` /
 * `studioMenu.seeLess` (rule 27).
 */
export function SeeMoreToggle({
  open,
  onToggle,
  testID,
  centered = false,
}: Readonly<SeeMoreToggleProps>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onPress={onToggle}
      hitSlop={10}
      alignItems="center"
      justifyContent={centered ? 'center' : 'flex-start'}
      gap={4}
      paddingVertical={4}
    >
      {centered ? (
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={18} color={primary} />
      ) : null}
      <Text fontSize={13} fontWeight="600" color="$primary">
        {t(open ? 'studioMenu.seeLess' : 'studioMenu.seeMore')}
      </Text>
    </XStack>
  );
}
