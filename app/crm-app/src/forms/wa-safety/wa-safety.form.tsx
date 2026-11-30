import { useMemo, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ToggleField } from '@/components/settings-editors/ToggleField';
import { TagsField } from '@/components/TagsField';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaSafetySchema,
  type WaSafetyNumberField,
  type WaSafetyValues,
} from './wa-safety.types';
import { WaTimeField } from './WaTimeField';

interface Props {
  initial: WaSafetyValues;
  /** Why saving failed, already worded. */
  error: string | null;
  saving: boolean;
  onSubmit: (values: WaSafetyValues) => void;
}

const REQUIRED_NUMBER = {};

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Card title={title}>
      <YStack gap="$3">{children}</YStack>
    </Card>
  );
}

/** Every limit on what the linked number may send — the portal's sending limits form. */
export function WaSafetyForm({ initial, error, saving, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaSafetyValues>(makeWaSafetySchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaSafetyValues, any, WaSafetyValues>({
    defaultValues: initial,
    resolver,
  });
  const number = (name: WaSafetyNumberField, label: string, hint?: string) => (
    <TextField
      control={control}
      name={name}
      label={label}
      hint={hint}
      keyboardType="number-pad"
      numeric={REQUIRED_NUMBER}
      testID={`wa-safety-${name}`}
    />
  );

  return (
    <YStack gap="$3" testID="wa-safety-form">
      <Section title={t('crmWaGen.safety.sectionHowMany')}>
        {number('daily_limit', t('crmWaGen.safety.dailyLimit'))}
        {number('hourly_limit', t('crmWaGen.safety.hourlyLimit'))}
        {number(
          'new_contacts_daily_limit',
          t('crmWaGen.safety.newLimit'),
          t('crmWaGen.safety.newLimitHint'),
        )}
        {number('cooldown_days', t('crmWaGen.safety.cooldown'))}
      </Section>
      <Section title={t('crmWaGen.safety.sectionWhen')}>
        {number('min_gap_seconds', t('crmWaGen.safety.minGap'), t('crmWaGen.safety.gapHint'))}
        {number('max_gap_seconds', t('crmWaGen.safety.maxGap'))}
        <WaTimeField
          control={control}
          name="send_from"
          label={t('crmWaGen.safety.sendFrom')}
          hint={t('crmWaGen.safety.hoursHint')}
        />
        <WaTimeField control={control} name="send_until" label={t('crmWaGen.safety.sendUntil')} />
      </Section>
      <Section title={t('crmWaGen.safety.sectionOptOut')}>
        <TagsField
          control={control}
          name="opt_out_keywords"
          label={t('crmWaGen.safety.keywords')}
          hint={t('crmWaGen.safety.keywordsHint')}
          testID="wa-safety-keywords"
        />
        <TextField
          control={control}
          name="opt_out_footer"
          label={t('crmWaGen.safety.footer')}
          hint={t('crmWaGen.safety.footerHint')}
          testID="wa-safety-footer"
        />
      </Section>
      <Section title={t('crmWaGen.safety.sectionAuto')}>
        {number('max_consecutive_failures', t('crmWaGen.safety.maxFailures'))}
        <ToggleField
          control={control}
          name="check_numbers"
          label={t('crmWaGen.safety.checkNumbers')}
          testID="wa-safety-check"
        />
        <ToggleField
          control={control}
          name="auto_pause"
          label={t('crmWaGen.safety.autoPause')}
          testID="wa-safety-pause"
        />
        <ToggleField
          control={control}
          name="sync_messages"
          label={t('crmWaGen.safety.syncMessages')}
          testID="wa-safety-sync"
        />
      </Section>
      {error ? (
        <Text color="$danger" role="alert" testID="wa-safety-error">
          {error}
        </Text>
      ) : null}
      <DuncitButton
        label={t('shell.common.save')}
        onPress={handleSubmit(onSubmit)}
        loading={saving}
        fullWidth
        testID="wa-safety-save"
      />
    </YStack>
  );
}
