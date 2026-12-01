import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import FormGrid from '../../forms/FormGrid';
import { resolverOf, useRuleMessages } from '../../forms/rules';
import { LimitsSection, RetentionSection } from './LimitsSections';
import { AutomationSection, PublishingSection, RecordingSection, VideoSection } from './MediaSections';
import ReachSection from './ReachSection';
import { settingsSchema, type SettingsForm } from './settings.types';

interface Props {
  initial: SettingsForm;
  busy: boolean;
  onSubmit: (values: SettingsForm) => void;
}

/** Every setting of the simulator but the emergency stop, saved together. */
export default function SettingsFormBody({ initial, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useRuleMessages();
  const schema = useMemo(() => settingsSchema({ ...messages, color: t('simulatorAdmin.settings.colorInvalid') }), [messages, t]);
  const { control, handleSubmit } = useForm<SettingsForm, unknown, SettingsForm>({ resolver: resolverOf(schema), defaultValues: initial });
  return (
    <FormGrid onSubmit={handleSubmit(onSubmit)} submitLabel={t('shell.common.save')} busy={busy}>
      <LimitsSection control={control} />
      <RetentionSection control={control} />
      <RecordingSection control={control} />
      <ReachSection control={control} />
      <AutomationSection control={control} />
      <PublishingSection control={control} />
      <VideoSection control={control} />
    </FormGrid>
  );
}
