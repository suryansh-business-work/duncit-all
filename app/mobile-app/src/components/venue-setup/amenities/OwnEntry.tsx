import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { NO_OWN_OPTION_CAP, makeOwnEntrySchema, type OwnEntryValues } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  /** The list's name, read out on the button and the input. */
  groupLabel: string;
  maxLength: number;
  /** `optionKey` of every entry already chosen in this list. */
  taken: ReadonlySet<string>;
  /** The owner's search — a search that found nothing can be added as typed. */
  initial: string;
  onAdd: (entry: string) => void;
  testID: string;
}

function OwnEntryForm({
  groupLabel,
  maxLength,
  taken,
  initial,
  onAdd,
  onClose,
  testID,
}: Readonly<Props & { onClose: () => void }>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const schema = useMemo(() => makeOwnEntrySchema(t, maxLength, taken), [t, maxLength, taken]);
  const { control, handleSubmit } = useForm<OwnEntryValues, unknown, OwnEntryValues>({
    resolver: formResolver<OwnEntryValues>(schema),
    defaultValues: { entry: initial },
  });
  const submit = () => fireAndForget(handleSubmit(({ entry }) => onAdd(entry))());
  const icon = (name: 'check' | 'close', label: string, onPress: () => void) => (
    <XStack
      testID={`${testID}-${name}`}
      role="button"
      aria-label={label}
      tabIndex={0}
      hitSlop={8}
      marginTop={28}
      padding={8}
      pressStyle={PRESS_STYLE.inline}
      onPress={onPress}
    >
      <MaterialIcons name={name} size={22} color={color} />
    </XStack>
  );

  return (
    <XStack gap={4} alignItems="flex-start" width="100%" testID={testID}>
      <YStack flex={1}>
        <FormTextField
          control={control}
          name="entry"
          label={t('partners.registerVenuePage.ownEntryLabel', { vars: { group: groupLabel } })}
          hint={
            maxLength < NO_OWN_OPTION_CAP
              ? t('partners.registerVenuePage.ownEntryHint', { vars: { max: maxLength } })
              : undefined
          }
        />
      </YStack>
      {icon('check', t('partners.registerVenuePage.addOwnEntry'), submit)}
      {icon('close', t('shell.common.cancel'), onClose)}
    </XStack>
  );
}

/** The "+" at the end of a chip list; pressed, it opens the input that adds an entry of the venue's own. */
export function OwnEntry(props: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const [open, setOpen] = useState(false);
  if (open) {
    const add = (entry: string) => {
      props.onAdd(entry);
      setOpen(false);
    };
    return (
      <OwnEntryForm
        {...props}
        testID={`${props.testID}-form`}
        onAdd={add}
        onClose={() => setOpen(false)}
      />
    );
  }
  return (
    <DuncitButton
      testID={props.testID}
      label={t('partners.registerVenuePage.addOwnEntry')}
      accessibilityLabel={t('partners.registerVenuePage.addOwnEntryTo', {
        vars: { group: props.groupLabel },
      })}
      icon={<MaterialIcons name="add" size={18} color={color} />}
      onPress={() => setOpen(true)}
      variant="outline"
      tone="neutral"
      size="sm"
    />
  );
}
