import { useMemo } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import {
  CLUB_WA_BATCH_WINDOWS,
  clubWaGroupKey,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { ChipSelectField } from '@/components/create-pod';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { groupLabel, type ClubWhatsappGroupChoice } from './clubWhatsapp.convert';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
  index: number;
  choices: readonly ClubWhatsappGroupChoice[];
  onRemove: (index: number) => void;
}

/** One group the club posts to: which group (through which number), whether it is primary, and how often it may hear from us. */
export function WhatsappDestinationRow({ control, index, choices, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { danger } = useThemeColors();
  const cannotPost = t('directory.clubs.whatsapp.cannotPost');
  const groups = useMemo(
    () =>
      choices.map((choice) => ({
        value: clubWaGroupKey(choice.account_key, choice.group_jid),
        label: groupLabel(choice),
        note: choice.can_post ? undefined : cannotPost,
        noteWarn: !choice.can_post,
      })),
    [choices, cannotPost],
  );
  // A group only its admins post in is listed, as the MUI picker lists it disabled, but cannot be picked.
  const blocked = useMemo(
    () => new Set(groups.filter((group) => group.note).map((group) => group.value)),
    [groups],
  );
  const batches = CLUB_WA_BATCH_WINDOWS.map((minutes) => ({
    value: String(minutes),
    label: t('directory.clubs.whatsapp.batchMinutes', { vars: { minutes } }),
  }));
  const testID = `club-wa-destination-${index}`;

  return (
    <YStack
      gap={12}
      paddingVertical={8}
      borderTopWidth={1}
      borderColor="$borderColor"
      testID={testID}
    >
      <Controller
        control={control}
        name={`destinations.${index}.group`}
        render={({ field, fieldState }) => (
          <ChipSelectField
            label={t('directory.clubs.whatsapp.group')}
            options={groups}
            value={field.value}
            onChange={(next) => {
              if (!blocked.has(next)) field.onChange(next);
            }}
            error={fieldState.error?.message}
            testID={`${testID}-group`}
          />
        )}
      />
      <Controller
        control={control}
        name={`destinations.${index}.batch_minutes`}
        render={({ field, fieldState }) => (
          <ChipSelectField
            label={t('directory.clubs.whatsapp.batch')}
            options={batches}
            value={String(field.value)}
            onChange={(next) => field.onChange(Number(next))}
            error={fieldState.error?.message}
            testID={`${testID}-batch`}
          />
        )}
      />
      <FormTextField
        control={control}
        name={`destinations.${index}.min_interval_minutes`}
        label={t('directory.clubs.whatsapp.interval')}
        keyboardType="number-pad"
        digitsOnly
      />
      <Controller
        control={control}
        name={`destinations.${index}.primary`}
        render={({ field }) => (
          <ToggleRow
            label={t('directory.clubs.whatsapp.primary')}
            value={field.value}
            onChange={field.onChange}
            testID={`${testID}-primary`}
          />
        )}
      />
      <Controller
        control={control}
        name={`destinations.${index}.enabled`}
        render={({ field }) => (
          <ToggleRow
            label={t('directory.clubs.whatsapp.groupOn')}
            value={field.value}
            onChange={field.onChange}
            testID={`${testID}-enabled`}
          />
        )}
      />
      <XStack>
        <DuncitButton
          label={t('directory.clubs.whatsapp.removeGroup')}
          variant="ghost"
          tone="danger"
          size="sm"
          icon={<MaterialIcons name="delete-outline" size={18} color={danger} />}
          onPress={() => onRemove(index)}
          testID={`${testID}-remove`}
        />
      </XStack>
    </YStack>
  );
}
