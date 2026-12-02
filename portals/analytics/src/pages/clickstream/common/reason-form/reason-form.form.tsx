import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { EMPTY_REASON, MAX_REASON, MIN_REASON, reasonSchema, type ReasonValues } from './reason-form.types';

interface Props {
  description?: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onSubmit: (values: ReasonValues) => void | Promise<void>;
}

/** One required reason, laid out as a dialog's content and actions. */
export default function ReasonForm({ description, confirmLabel, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<ReasonValues>({
    defaultValues: EMPTY_REASON,
    resolver: zodResolver(
      reasonSchema({
        required: t('analytics.clickstream.reason.required', { vars: { min: MIN_REASON } }),
        tooLong: t('analytics.clickstream.reason.tooLong', { vars: { max: MAX_REASON } }),
      })
    ),
    mode: 'onSubmit',
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="clickstream-reason-form">
      <DialogContent dividers>
        <Stack spacing={2}>
          {description && <Typography variant="body2">{description}</Typography>}
          <RhfTextField<ReasonValues>
            control={control}
            name="reason"
            label={t('analytics.clickstream.reason.label')}
            hint={t('analytics.clickstream.reason.hint')}
            required
            multiline
            minRows={2}
            autoFocus
            slotProps={{ htmlInput: { 'data-testid': 'clickstream-reason-input', maxLength: MAX_REASON } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('analytics.clickstream.action.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="clickstream-reason-submit">
          {confirmLabel}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
