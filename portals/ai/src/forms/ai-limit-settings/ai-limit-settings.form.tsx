import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { aiLimitSettingsInitial, buildAiLimitSettingsSchema, toSettingsInput, type AiLimitSettingsFormProps, type AiLimitSettingsValues } from './ai-limit-settings.types';

type SettingsResolver = Resolver<AiLimitSettingsValues, unknown, AiLimitSettingsValues>;

/** Usage & Limits › Settings (RHF + Zod): on or off, the defaults, what is never stopped, who is emailed. */
export default function AiLimitSettingsForm({ settings, features, submitting, onSubmit }: Readonly<AiLimitSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAiLimitSettingsSchema(t), [t]);
  const initial = useMemo(() => aiLimitSettingsInitial(settings), [settings]);
  const { control, handleSubmit, reset, formState } = useForm<AiLimitSettingsValues, unknown, AiLimitSettingsValues>({
    defaultValues: initial,
    resolver: zodResolver(schema) as unknown as SettingsResolver,
    mode: 'onChange',
  });
  useEffect(() => reset(initial), [initial, reset]);

  const featureOptions = useMemo(() => features.map((feature) => ({ value: feature.key, label: `${feature.module} · ${feature.label}` })), [features]);
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit((values) => onSubmit(toSettingsInput(values)))} spacing={2} data-testid="ai-limit-settings-form">
      <SectionCard title={t('ai.limits.settings.rules')} subtitle={t('ai.limits.settings.rulesHint')}>
        <Stack spacing={1.5}>
          <RhfSwitch control={control} name="enabled" label={t('ai.limits.settings.enabled')} hint={t('ai.limits.settings.enabledHint')} />
          <RhfSelect
            control={control}
            name="period"
            label={t('ai.limits.settings.period')}
            hint={t('ai.limits.settings.periodHint')}
            options={[
              { value: 'DAY', label: t('ai.limits.settings.day') },
              { value: 'WEEK', label: t('ai.limits.settings.week') },
              { value: 'MONTH', label: t('ai.limits.settings.month') },
            ]}
          />
          <RhfTextField control={control} name="default_user_usd" label={t('ai.limits.settings.userUsd')} hint={t('ai.limits.settings.userUsdHint')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
          <RhfTextField control={control} name="default_user_limit_tokens" label={t('ai.limits.settings.userTokens')} hint={t('ai.limits.settings.userTokensHint')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          <RhfTextField control={control} name="default_channel_usd" label={t('ai.limits.settings.channelUsd')} hint={t('ai.limits.settings.channelUsdHint')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
          <RhfSelect control={control} name="exempt_tasks" multiple label={t('ai.limits.settings.exempt')} hint={t('ai.limits.settings.exemptHint')} options={featureOptions} />
        </Stack>
      </SectionCard>
      <SectionCard title={t('ai.limits.settings.emails')} subtitle={t('ai.limits.settings.emailsHint')}>
        <Stack spacing={1.5}>
          <RhfSwitch control={control} name="email_admins" label={t('ai.limits.settings.emailAdmins')} hint={t('ai.limits.settings.emailAdminsHint')} />
          <RhfSwitch control={control} name="email_users" label={t('ai.limits.settings.emailUsers')} hint={t('ai.limits.settings.emailUsersHint')} />
          <RhfTextField control={control} name="alert_emails" label={t('ai.limits.settings.alertEmails')} hint={t('ai.limits.settings.alertEmailsHint')} multiline />
        </Stack>
      </SectionCard>
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton type="submit" variant="contained" disabled={submitting || !formState.isDirty || !formState.isValid}>
          {t('ai.limits.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
