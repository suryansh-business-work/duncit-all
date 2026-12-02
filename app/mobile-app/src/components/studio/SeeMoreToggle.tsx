import { Text } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

interface SeeMoreToggleProps {
  open: boolean;
  onToggle: () => void;
  testID: string;
}

/**
 * The "See more" / "See less" line under a dashboard's four key tiles. It says
 * whether the fold is open to a screen reader as well (`aria-expanded`). The
 * MUI twin is `SeeMoreFold` in @duncit/ui; both read `studioMenu.seeMore` /
 * `studioMenu.seeLess` (rule 27).
 */
export function SeeMoreToggle({ open, onToggle, testID }: Readonly<SeeMoreToggleProps>) {
  const { t } = useTranslation();
  return (
    <Text
      testID={testID}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onPress={onToggle}
      hitSlop={10}
      fontSize={13}
      fontWeight="600"
      color="$primary"
      paddingVertical={4}
    >
      {t(open ? 'studioMenu.seeLess' : 'studioMenu.seeMore')}
    </Text>
  );
}
