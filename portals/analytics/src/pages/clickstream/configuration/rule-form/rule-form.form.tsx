import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, DialogContent, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { CLICKSTREAM_PLATFORMS } from '../../common/labels';
import NumberField from '../../common/NumberField';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { UntilField } from '../toggle-form';
import { MATCH_HINT, MAX_PERSON_DAYS, RULE_SCOPES, SCOPE_LABEL, ruleSchema, type RuleScope, type RuleValues } from './rule-form.types';

interface Props {
  defaultValues: RuleValues;
  /** Every switch key the configuration has. */
  switchKeys: readonly string[];
  /** The scopes this list offers. */
  scopes?: readonly RuleScope[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: RuleValues) => void | Promise<void>;
}

/** One rule: who or what it matches, which switches it turns on or off, its sampling, and when it is live. */
export default function RuleForm({ defaultValues, switchKeys, scopes = RULE_SCOPES, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<RuleValues>({
    defaultValues,
    resolver: zodResolver(
      ruleSchema({
        matchRequired: t('analytics.clickstream.rules.matchRequired'),
        globalMatch: t('analytics.clickstream.rules.globalMatch'),
        overlap: t('analytics.clickstream.rules.overlap'),
        nothingSet: t('analytics.clickstream.rules.nothingSet'),
        rateRange: t('analytics.clickstream.rules.rateRange'),
        windowOrder: t('analytics.clickstream.rules.windowOrder'),
        personEnd: t('analytics.clickstream.rules.personEnd', { vars: { days: MAX_PERSON_DAYS } }),
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      })
    ),
    mode: 'onSubmit',
  });
  const scope = useWatch({ control, name: 'scope' });
  const switchOptions = switchKeys.map((key) => ({ value: key, label: key }));
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="clickstream-rule-form">
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <RhfSelect<RuleValues> control={control} name="scope" required label={t('analytics.clickstream.rules.scope')} hint={t('analytics.clickstream.rules.scopeHint')} options={scopes.map((value) => ({ value, label: t(SCOPE_LABEL[value]) }))} />
            <RhfSelect<RuleValues>
              control={control}
              name="platform"
              label={t('analytics.clickstream.col.platform')} hint={t('analytics.clickstream.rules.platformHint')}
              options={[{ value: '', label: t('analytics.product.filter.allPlatforms') }, ...CLICKSTREAM_PLATFORMS.map((one) => ({ value: one.value, label: t(one.label) }))]}
            />
          </Stack>
          <RhfTextField<RuleValues> control={control} name="match" required label={t('analytics.clickstream.rules.match')} hint={t(MATCH_HINT[scope])} slotProps={{ htmlInput: { 'data-testid': 'clickstream-rule-match' } }} />
          <RhfSelect<RuleValues> control={control} name="turn_on" multiple label={t('analytics.clickstream.rules.turnOn')} hint={t('analytics.clickstream.rules.turnOnHint')} options={switchOptions} />
          <RhfSelect<RuleValues> control={control} name="turn_off" multiple label={t('analytics.clickstream.rules.turnOff')} hint={t('analytics.clickstream.rules.turnOffHint')} options={switchOptions} />
          <NumberField<RuleValues> control={control} name="sample_rate" label={t('analytics.clickstream.rules.sampleRate')} hint={t('analytics.clickstream.rules.sampleRateHint')} min={0} max={1} step={0.01} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <UntilField<RuleValues> control={control} name="starts_at" label={t('analytics.clickstream.rules.startsAt')} hint={t('analytics.clickstream.rules.startsAtHint')} testId="clickstream-rule-starts" />
            <UntilField<RuleValues> control={control} name="expires_at" label={t('analytics.clickstream.rules.expiresAt')} hint={t('analytics.clickstream.rules.expiresAtHint')} testId="clickstream-rule-expires" />
          </Stack>
          <RhfSwitch<RuleValues> control={control} name="enabled" label={t('analytics.clickstream.rules.enabled')} hint={t('analytics.clickstream.rules.enabledHint')} />
          <RhfTextField<RuleValues> control={control} name="reason" required label={t('analytics.clickstream.reason.label')} slotProps={{ htmlInput: { maxLength: MAX_REASON, 'data-testid': 'clickstream-rule-reason' } }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('analytics.clickstream.action.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="clickstream-rule-save">
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
