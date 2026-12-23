import { useMemo } from 'react';
import { useController, useForm } from 'react-hook-form';
import { Label, Text, XStack, YStack } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { ChoiceField } from '@/components/ChoiceField';
import { DateField } from '@/components/DateField';
import { DuncitButton } from '@/components/DuncitButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  languageOptions,
  makeNotetakerScheduleSchema,
  scheduleDefaults,
  type NotetakerScheduleValues,
} from './notetaker-schedule.types';

interface Props {
  onSubmit: (values: NotetakerScheduleValues) => Promise<void>;
  /** Opened from Join now: "now" is picked. */
  joinNow: boolean;
  error?: string | null;
}

/**
 * Send the note taker to a Google Meet: a title, the Meet link, now or at a
 * time (the phone's picker, shown in the admin's date format), whether it joins
 * on its own, the language spoken, and the required recording consent.
 */
export function NotetakerScheduleForm({ onSubmit, joinNow, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => formResolver<NotetakerScheduleValues>(makeNotetakerScheduleSchema(t)),
    [t],
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, formState } = useForm<NotetakerScheduleValues, any>({
    defaultValues: scheduleDefaults(joinNow),
    resolver,
    mode: 'onTouched',
  });
  const { field: when } = useController({ control, name: 'when' });
  const { field: at, fieldState: atState } = useController({ control, name: 'scheduled_at' });
  const { field: autoJoin } = useController({ control, name: 'auto_join' });
  const { field: consent, fieldState: consentState } = useController({
    control,
    name: 'consent_confirmed',
  });
  const later = when.value === 'later';

  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="title"
        label={t('notetaker.schedule.titleLabel')}
        required
        testID="notetaker-title"
      />
      <TextField
        control={control}
        name="meeting_url"
        label={t('notetaker.schedule.meetUrl')}
        hint={t('notetaker.schedule.meetUrlHint')}
        keyboardType="url"
        autoComplete="off"
        required
        testID="notetaker-url"
      />
      <YStack gap="$2">
        <Label fontWeight="600">{t('notetaker.schedule.when')}</Label>
        <XStack gap="$2" role="radiogroup" aria-label={t('notetaker.schedule.when')}>
          <SelectChip
            label={t('notetaker.schedule.now')}
            selected={!later}
            onPress={() => when.onChange('now')}
            testID="notetaker-when-now"
          />
          <SelectChip
            label={t('notetaker.schedule.later')}
            selected={later}
            onPress={() => when.onChange('later')}
            testID="notetaker-when-later"
          />
        </XStack>
      </YStack>
      {later ? (
        <>
          <DateField
            label={t('notetaker.schedule.at')}
            mode="datetime"
            value={at.value}
            onChange={at.onChange}
            minimumDate={new Date()}
            placeholder={t('notetaker.validation.when')}
            error={atState.error?.message}
            testID="notetaker-at"
          />
          <XStack alignItems="center" gap="$3">
            <YStack flex={1}>
              <Text>{t('notetaker.schedule.autoJoin')}</Text>
              <Text color="$muted" fontSize="$2">
                {t('notetaker.schedule.autoJoinHint')}
              </Text>
            </YStack>
            <Toggle
              checked={autoJoin.value}
              onChange={autoJoin.onChange}
              label={t('notetaker.schedule.autoJoin')}
              testID="notetaker-auto-join"
            />
          </XStack>
        </>
      ) : null}
      <ChoiceField
        control={control}
        name="language"
        label={t('notetaker.schedule.language')}
        options={languageOptions(t)}
        noneLabel={t('notetaker.language.default')}
        testID="notetaker-language"
      />
      <YStack gap="$1">
        <CheckRow
          checked={consent.value}
          onChange={consent.onChange}
          label={t('notetaker.schedule.consent')}
          testID="notetaker-consent"
        />
        <Text color="$muted" fontSize="$2">
          {t('notetaker.schedule.consentHint')}
        </Text>
        {consentState.error ? (
          <Text color="$danger" fontSize="$2" role="alert">
            {consentState.error.message}
          </Text>
        ) : null}
      </YStack>
      <DuncitButton
        label={t('notetaker.schedule.submit')}
        onPress={handleSubmit(onSubmit)}
        loading={formState.isSubmitting}
        fullWidth
        testID="notetaker-submit"
      />
      {error ? (
        <Text color="$danger" role="alert" testID="notetaker-schedule-error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
