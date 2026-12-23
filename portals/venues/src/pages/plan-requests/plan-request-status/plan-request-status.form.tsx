import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { PLAN_REQUEST_STATUSES, planRequestStatusLabels } from '../labels';
import {
  buildPlanRequestStatusSchema,
  PLAN_REQUEST_NOTE_MAX,
  type PlanRequestStatusFormProps,
  type PlanRequestStatusFormValues,
} from './plan-request-status.types';

const TITLE_ID = 'venues-plan-request-status-title';

/** Move one plan request along (New → Contacted → Bought a plan or Not interested) and keep a note on it. */
export default function PlanRequestStatusForm({ name, initial, submitting, onClose, onSubmit }: Readonly<PlanRequestStatusFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildPlanRequestStatusSchema(t), [t]);
  const options = useMemo(() => {
    const labels = planRequestStatusLabels(t);
    return PLAN_REQUEST_STATUSES.map((status) => ({ value: status, label: labels[status] }));
  }, [t]);
  const open = name !== null;
  const { control, handleSubmit, reset } = useForm<PlanRequestStatusFormValues, unknown, PlanRequestStatusFormValues>({
    defaultValues: initial,
    resolver: zodResolver(schema) as unknown as Resolver<PlanRequestStatusFormValues, unknown, PlanRequestStatusFormValues>,
  });

  useEffect(() => {
    if (open) reset(initial);
  }, [open, initial, reset]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={TITLE_ID}>
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="venues-plan-request-status-form">
        <DialogTitle id={TITLE_ID}>{t('venuePlanRequests.console.dialog.title', { vars: { name: name ?? '' } })}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <RhfSelect control={control} name="status" required label={t('venuePlanRequests.console.dialog.status')} options={options} />
            <RhfTextField
              control={control}
              name="note"
              multiline
              minRows={3}
              label={t('venuePlanRequests.console.dialog.note')}
              hint={t('venuePlanRequests.console.dialog.noteHint', { vars: { max: PLAN_REQUEST_NOTE_MAX } })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose} disabled={submitting}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
            {t('shell.common.save')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
