import { useState } from 'react';
import { Modal, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { resolveColorMode, useAppearanceStore } from '@/stores/appearance.store';

interface Props {
  title: string;
  value: Date | null;
  mode: 'date' | 'time' | 'datetime';
  minimumDate?: Date;
  maximumDate?: Date;
  onDone: (value: Date) => void;
  onCancel: () => void;
  testID: string;
}

/** Now, or the chosen value, kept inside the field's limits. */
function startOf({ value, minimumDate, maximumDate }: Readonly<Props>) {
  const start = value ?? new Date();
  if (minimumDate && start < minimumDate) return minimumDate;
  if (maximumDate && start > maximumDate) return maximumDate;
  return start;
}

/** The iOS picker in a sheet from the bottom: turn the wheels, then Done. */
export function DatePickerSheet(props: Readonly<Props>) {
  const { title, mode, minimumDate, maximumDate, onDone, onCancel, testID } = props;
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  // The app has its own light/dark choice; without this the wheels follow the phone's.
  const themeVariant = resolveColorMode(
    useAppearanceStore((s) => s.mode),
    useColorScheme(),
  );
  const [draft, setDraft] = useState(() => startOf(props));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
      <YStack flex={1} justifyContent="flex-end" backgroundColor="$scrim">
        <YStack
          backgroundColor="$surface"
          borderTopLeftRadius={RADII.lg}
          borderTopRightRadius={RADII.lg}
          padding="$4"
          paddingBottom={bottom}
          gap="$2"
          testID={`${testID}-sheet`}
        >
          <Text fontWeight="700" fontSize="$5" role="heading">
            {title}
          </Text>
          <DateTimePicker
            value={draft}
            mode={mode}
            display="spinner"
            themeVariant={themeVariant}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onValueChange={(_event, date) => setDraft(date)}
            testID={`${testID}-picker`}
          />
          <XStack gap="$2" justifyContent="flex-end" paddingBottom="$3">
            <DuncitButton
              label={t('shell.common.cancel')}
              variant="ghost"
              onPress={onCancel}
              testID={`${testID}-cancel`}
            />
            <DuncitButton
              label={t('crmApp.postCall.done')}
              onPress={() => onDone(draft)}
              testID={`${testID}-done`}
            />
          </XStack>
        </YStack>
      </YStack>
    </Modal>
  );
}
