import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandActionItem, BrandActionKey } from './brand-actions';

interface Props {
  /** The brand's name. */
  title: string;
  items: BrandActionItem[];
  onPick: (key: BrandActionKey) => void;
  onClose: () => void;
}

/** A brand row's menu as a sheet — the Partner table's row menu. Mounted only while open. */
export function BrandActionsSheet({ title, items, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color, danger, muted } = useThemeColors();
  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="brand-actions-sheet"
      title={title}
      closeLabel={t('shell.common.close')}
    >
      <YStack>
        {items.map((item) => {
          let tint = color;
          if (item.disabled) tint = muted;
          else if (item.destructive) tint = danger;
          return (
            <XStack
              key={item.key}
              role="button"
              aria-disabled={item.disabled === true}
              tabIndex={0}
              alignItems="center"
              gap={12}
              paddingVertical={12}
              opacity={item.disabled ? 0.5 : 1}
              pressStyle={item.disabled ? undefined : PRESS_STYLE.row}
              onPress={item.disabled ? undefined : () => onPick(item.key)}
              testID={`brand-action-${item.key}`}
            >
              <MaterialIcons name={item.icon} size={20} color={tint} />
              <Text fontSize={15} color={item.destructive ? '$danger' : '$color'}>
                {t(item.label)}
              </Text>
            </XStack>
          );
        })}
      </YStack>
    </DuncitDialog>
  );
}
