import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { layout, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

interface Option<Value extends string> {
  value: Value;
  label: string;
}

interface Props<Value extends string> {
  /** What is being picked — heads the sheet and starts the pill's words. */
  label: string;
  options: readonly Option<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  testID: string;
}

/**
 * One soft pill reading "Status: All statuses", which opens a bottom sheet of
 * the choices with the current one ticked. mWeb twin: club-pods-page/StatusPicker.
 */
export function StatusPicker<Value extends string>({
  label,
  options,
  value,
  onChange,
  testID,
}: Readonly<Props<Value>>) {
  const { t } = useTranslation();
  const { color: ink, primary } = useThemeColors();
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value)?.label ?? '';
  const shown = `${label}: ${current}`;

  return (
    <XStack>
      <XStack
        testID={testID}
        role="button"
        tabIndex={0}
        aria-label={shown}
        onPress={() => setOpen(true)}
        hitSlop={hitSlopFor(layout.chipHeight)}
        minHeight={layout.chipHeight}
        alignItems="center"
        gap={spacing.sm}
        paddingHorizontal={spacing.lg}
        borderRadius={999}
        backgroundColor="$soft"
        pressStyle={PRESS_STYLE.control}
      >
        <Text fontSize={13} fontWeight="600" color="$color">
          {shown}
        </Text>
        <MaterialIcons name="expand-more" size={18} color={ink} />
      </XStack>
      <DuncitDialog
        testID={`${testID}-sheet`}
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        closeLabel={t('mweb.common.close')}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <XStack
              key={option.value}
              testID={`${testID}-${option.value}`}
              role="radio"
              tabIndex={0}
              aria-label={option.label}
              aria-checked={selected}
              onPress={() => {
                onChange(option.value);
                setOpen(false);
              }}
              minHeight={52}
              alignItems="center"
              justifyContent="space-between"
              borderBottomWidth={1}
              borderColor="$borderColor"
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={15} fontWeight="600" color="$color">
                {option.label}
              </Text>
              {selected ? <MaterialIcons name="check" size={20} color={primary} /> : null}
            </XStack>
          );
        })}
      </DuncitDialog>
    </XStack>
  );
}
