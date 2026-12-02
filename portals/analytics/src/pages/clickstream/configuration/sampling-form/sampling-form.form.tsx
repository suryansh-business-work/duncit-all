import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import NumberField from '../../common/NumberField';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { UntilField } from '../toggle-form';
import { SAMPLING_SCOPES, SAMPLING_SCOPE_LABEL, samplingSchema, type SamplingValues } from './sampling-form.types';

interface Props {
  defaultValues: SamplingValues;
  disabled?: boolean;
  busy: boolean;
  onSubmit: (values: SamplingValues) => Promise<boolean>;
}

/** The share of sessions that send non-essential events and that are recorded for replay — for everybody, or one scope. */
export default function SamplingForm({ defaultValues, disabled, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, reset } = useForm<SamplingValues>({
    defaultValues,
    resolver: zodResolver(
      samplingSchema({
        rateRange: t('analytics.clickstream.rules.rateRange'),
        rateRequired: t('analytics.clickstream.sampling.rateRequired'),
        scopedRate: t('analytics.clickstream.sampling.scopedRate'),
        matchRequired: t('analytics.clickstream.rules.matchRequired'),
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      })
    ),
    mode: 'onSubmit',
  });
  const scope = useWatch({ control, name: 'scope' });
  const submit = async (values: SamplingValues) => {
    if (await onSubmit(values)) reset({ ...values, reason: '' });
  };
  return (
    <form onSubmit={handleSubmit(submit)} noValidate data-testid="clickstream-sampling-form">
      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
          <RhfSelect<SamplingValues> control={control} name="scope" label={t('analytics.clickstream.rules.scope')} options={SAMPLING_SCOPES.map((value) => ({ value, label: t(SAMPLING_SCOPE_LABEL[value]) }))} />
          {scope && <RhfTextField<SamplingValues> control={control} name="match" required size="small" label={t('analytics.clickstream.rules.match')} />}
        </Stack>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
          <NumberField<SamplingValues> control={control} name="sample_rate" label={t('analytics.clickstream.sampling.sampleRate')} hint={t('analytics.clickstream.rules.sampleRateHint')} min={0} max={1} step={0.01} disabled={disabled} />
          <NumberField<SamplingValues> control={control} name="replay_sample_rate" label={t('analytics.clickstream.sampling.replayRate')} hint={t('analytics.clickstream.rules.sampleRateHint')} min={0} max={1} step={0.01} disabled={disabled} />
        </Stack>
        <UntilField<SamplingValues> control={control} name="expires_at" label={t('analytics.clickstream.rules.expiresAt')} testId="clickstream-sampling-expires" />
        <RhfTextField<SamplingValues> control={control} name="reason" required disabled={disabled} label={t('analytics.clickstream.reason.label')} slotProps={{ htmlInput: { maxLength: MAX_REASON, 'data-testid': 'clickstream-sampling-reason' } }} />
        <DuncitButton type="submit" variant="contained" disabled={disabled} loading={busy} sx={{ alignSelf: 'flex-start' }} data-testid="clickstream-sampling-save">
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
