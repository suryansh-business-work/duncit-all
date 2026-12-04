import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { MAX_REASON, MIN_REASON } from '../../common/reason-form';
import { EMPTY_TOGGLE, toggleSchema, type ToggleValues } from './toggle-form.types';
import UntilField from './UntilField';

interface Props {
  description: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: ToggleValues) => void | Promise<void>;
}

/** Why a switch changes, and optionally until when (it then goes back on its own). */
export default function ToggleForm({ description, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<ToggleValues>({
    defaultValues: EMPTY_TOGGLE,
    resolver: zodResolver(
      toggleSchema({
        reasonRequired: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        reasonTooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
        untilRequired: t('analytics.clickstream.switches.untilRequired'),
        untilFuture: t('analytics.clickstream.switches.untilFuture'),
      })
    ),
    mode: 'onSubmit',
  });
  const temporary = useWatch({ control, name: 'temporary' });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="clickstream-toggle-form">
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2">{description}</Typography>
          <RhfTextField<ToggleValues>
            control={control}
            name="reason"
            required
            multiline
            minRows={2}
            label={t('analytics.clickstream.reason.label')}
            slotProps={{ htmlInput: { maxLength: MAX_REASON, 'data-testid': 'clickstream-toggle-reason' } }}
          />
          <RhfSwitch<ToggleValues> control={control} name="temporary" label={t('analytics.clickstream.switches.temporary')} hint={t('analytics.clickstream.switches.temporaryHint')} />
          {temporary && <UntilField<ToggleValues> control={control} name="until" label={t('analytics.clickstream.switches.until')} testId="clickstream-toggle-until" />}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('analytics.clickstream.action.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="clickstream-toggle-save">
          {t('analytics.clickstream.action.save')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
