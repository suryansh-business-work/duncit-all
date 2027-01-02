import { useEffect, useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, MenuItem, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { buildAskDuncitGuardSchema, type AskDuncitGuardFormProps, type AskDuncitGuardValues } from './ask-duncit-guard.types';

type GuardResolver = Resolver<AskDuncitGuardValues, unknown, AskDuncitGuardValues>;

/** How attempts to hijack the assistant are treated (RHF + Zod). */
export default function AskDuncitGuardForm({ initialValues, disabled, submitting, onSubmit }: Readonly<AskDuncitGuardFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAskDuncitGuardSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<AskDuncitGuardValues, unknown, AskDuncitGuardValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as unknown as GuardResolver,
    mode: 'onChange',
  });
  const autoSuspend = useWatch({ control, name: 'auto_suspend' });
  // Read together: behind an || the validity is only subscribed to after the first
  // change, and Save stayed off until a second one.
  const { isDirty, isValid } = formState;
  useEffect(() => reset(initialValues), [initialValues, reset]);

  return (
    <Card component="form" variant="outlined" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="ask-duncit-guard-form">
      <CardContent>
        <Stack sx={{ gap: 2.5 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('ai.askDuncit.guard.settings')}
          </Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <RhfTextField control={control} name="strictness" select label={t('ai.askDuncit.guard.strictness')} hint={t('ai.askDuncit.guard.strictnessHint')} fullWidth disabled={disabled}>
                <MenuItem value="STANDARD">{t('ai.askDuncit.guard.standard')}</MenuItem>
                <MenuItem value="STRICT">{t('ai.askDuncit.guard.strict')}</MenuItem>
              </RhfTextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <RhfTextField control={control} name="flagged_content" select label={t('ai.askDuncit.guard.flagged')} hint={t('ai.askDuncit.guard.flaggedHint')} fullWidth disabled={disabled}>
                <MenuItem value="FENCE">{t('ai.askDuncit.guard.fence')}</MenuItem>
                <MenuItem value="WITHHOLD">{t('ai.askDuncit.guard.withhold')}</MenuItem>
              </RhfTextField>
            </Grid>
          </Grid>
          <RhfSwitch control={control} name="block_escalation" label={t('ai.askDuncit.guard.blockEscalation')} hint={t('ai.askDuncit.guard.blockEscalationHint')} disabled={disabled} />
          <RhfSwitch control={control} name="block_external_links" label={t('ai.askDuncit.guard.blockLinks')} hint={t('ai.askDuncit.guard.blockLinksHint')} disabled={disabled} />
          <RhfTextField control={control} name="blocked_phrases" label={t('ai.askDuncit.guard.phrases')} hint={t('ai.askDuncit.guard.phrasesHint')} multiline minRows={3} maxRows={10} fullWidth disabled={disabled} />
          <RhfSwitch control={control} name="auto_suspend" label={t('ai.askDuncit.guard.autoSuspend')} hint={t('ai.askDuncit.guard.autoSuspendHint')} disabled={disabled} />
          {autoSuspend && (
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <RhfTextField control={control} name="suspend_after" type="number" label={t('ai.askDuncit.guard.after')} hint={t('ai.askDuncit.guard.afterHint')} fullWidth disabled={disabled} />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <RhfTextField control={control} name="suspend_window_minutes" type="number" label={t('ai.askDuncit.guard.window')} hint={t('ai.askDuncit.guard.windowHint')} fullWidth disabled={disabled} />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <RhfTextField control={control} name="suspend_hours" type="number" label={t('ai.askDuncit.guard.hours')} hint={t('ai.askDuncit.guard.hoursHint')} fullWidth disabled={disabled} />
              </Grid>
            </Grid>
          )}
          {!disabled && (
            <DuncitButton type="submit" variant="contained" disabled={submitting || !isDirty || !isValid} sx={{ alignSelf: 'flex-end' }}>
              {t('ai.askDuncit.save')}
            </DuncitButton>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
