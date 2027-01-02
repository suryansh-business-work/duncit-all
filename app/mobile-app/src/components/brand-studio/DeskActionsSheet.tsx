import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export interface DeskAction<Key extends string> {
  key: Key;
  /** Already in the partner's language. */
  label: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  destructive?: boolean;
  disabled?: boolean;
}

interface Props<Key extends string> {
  /** What the menu is for: the brand's or the product's name. */
  title: string;
  items: readonly DeskAction<Key>[];
  onPick: (key: Key) => void;
  onClose: () => void;
  /** A line under the actions, e.g. why one is off; shown as `<id>-actions-hint`. */
  hint?: string;
  /** `<id>-actions-sheet` and `<id>-action-<key>`. */
  testID: string;
}

/** A Brand Studio row's menu as a sheet: the Partner table's row menu. Mounted only while open. */
export function DeskActionsSheet<Key extends string>({
  title,
  items,
  onPick,
  onClose,
  hint,
  testID,
}: Readonly<Props<Key>>) {
  const { t } = useTranslation();
  const { primary, danger, muted } = useThemeColors();
  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID={`${testID}-actions-sheet`}
      title={title}
      closeLabel={t('shell.common.close')}
    >
      <YStack>
        {items.map((item) => {
          let tint = primary;
          if (item.disabled) tint = muted;
          else if (item.destructive) tint = danger;
          return (
            <XStack
              key={item.key}
              role="button"
              aria-disabled={item.disabled === true}
              tabIndex={0}
              alignItems="center"
              gap={16}
              minHeight={48}
              paddingVertical={12}
              opacity={item.disabled ? 0.5 : 1}
              pressStyle={item.disabled ? undefined : PRESS_STYLE.row}
              onPress={item.disabled ? undefined : () => onPick(item.key)}
              testID={`${testID}-action-${item.key}`}
            >
              <MaterialIcons name={item.icon} size={20} color={tint} />
              <Text fontSize={15} fontWeight="700" color={item.destructive ? '$danger' : '$color'}>
                {item.label}
              </Text>
            </XStack>
          );
        })}
        {hint ? (
          <Text fontSize={13} color="$muted" paddingTop={8} testID={`${testID}-actions-hint`}>
            {hint}
          </Text>
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}
