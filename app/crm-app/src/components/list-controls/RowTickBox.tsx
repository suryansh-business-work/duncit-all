import { MaterialIcons } from '@expo/vector-icons';
import { XStack, useTheme } from 'tamagui';

import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';

interface Props {
  /** The row it ticks, read out with it. */
  name: string;
  checked: boolean;
  onToggle: () => void;
  testID: string;
}

/** The tick box in front of a list row (the portal grid's checkbox column), its own touch target. */
export function RowTickBox({ name, checked, onToggle, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <XStack
      accessible
      role="checkbox"
      aria-checked={checked}
      aria-label={`${t('shell.table.selectRow')}: ${name}`}
      onPress={() => {
        haptics.tap();
        onToggle();
      }}
      width={MOBILE.touch}
      minHeight={MOBILE.touch}
      alignItems="center"
      justifyContent="center"
      testID={testID}
    >
      <MaterialIcons
        name={checked ? 'check-box' : 'check-box-outline-blank'}
        size={MOBILE.icon}
        color={checked ? theme.primary?.val : theme.muted?.val}
      />
    </XStack>
  );
}
