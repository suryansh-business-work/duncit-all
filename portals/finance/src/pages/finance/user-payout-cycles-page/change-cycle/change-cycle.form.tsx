import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import {
  DEFAULT_PAYOUT_CYCLE,
  makeUserPayoutCycleSchema,
  PAYOUT_CYCLE_REASON_MAX,
  PAYOUT_CYCLES,
  payoutCycleArg,
  type PayoutCycle,
} from '@duncit/forms/schemas';
import { SET_USER_PAYOUT_CYCLE } from '../queries';
import { cycleLabel } from '../options';
import { startValues, type CycleTarget, type UserPayoutCycleValues } from './change-cycle.types';

interface Props {
  /** The person being changed; null keeps the dialog closed. */
  row: CycleTarget | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Finance sets one person's payout cycle, or sends them back to Duncit's default,
 * with a reason that is saved in their change log. The server re-checks the
 * caller's role and city; this dialog only collects the choice.
 */
export default function ChangeCycleForm({ row, onClose, onSaved }: Readonly<Props>) {
  // Mounted only while someone is being changed, so each person starts on a fresh form.
  return row ? <ChangeCycleDialog key={row.user_id} row={row} onClose={onClose} onSaved={onSaved} /> : null;
}

function ChangeCycleDialog({ row, onClose, onSaved }: Readonly<Props & { row: CycleTarget }>) {
  const { t } = useTranslation();
  const [save, { loading, error }] = useMutation(SET_USER_PAYOUT_CYCLE);
  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<UserPayoutCycleValues>({
    resolver: zodResolver(makeUserPayoutCycleSchema(t)) as unknown as Resolver<UserPayoutCycleValues>,
    defaultValues: startValues(row),
  });

  const submit = handleSubmit(async (values) => {
    // A refusal is shown from the mutation's error state; the dialog stays open.
    const saved = await save({ variables: { user_id: row.user_id, mode: payoutCycleArg(values.mode), reason: values.reason.trim() } }).then(
      () => true,
      () => false,
    );
    if (!saved) return;
    notifySuccess(t('withdraw.cycle.saved'));
    onSaved();
  });

  return (
    <Dialog open onClose={loading ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 700 }}>{t('finance.userPayoutCycles.changeTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack component="form" id="change-cycle-form" noValidate onSubmit={submit} spacing={2} sx={{ pt: 0.5 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('finance.userPayoutCycles.changeFor', { vars: { name: row.name || row.email } })}
          </Typography>
          <Controller
            name="mode"
            control={control}
            render={({ field }) => (
              <TextField select label={t('withdraw.cycle.label')} {...field}>
                <MenuItem value={DEFAULT_PAYOUT_CYCLE} data-testid="change-cycle-DEFAULT">
                  {t('withdraw.cycle.default', { vars: { cycle: cycleLabel(t, row.default_payout_mode as PayoutCycle) } })}
                </MenuItem>
                {PAYOUT_CYCLES.map((cycle) => (
                  <MenuItem key={cycle} value={cycle} data-testid={`change-cycle-${cycle}`}>
                    {cycleLabel(t, cycle)}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />
          <TextField
            label={t('finance.userPayoutCycles.reason')}
            required
            multiline
            minRows={2}
            {...register('reason')}
            error={!!errors.reason}
            helperText={errors.reason?.message ?? `${watch('reason').length}/${PAYOUT_CYCLE_REASON_MAX}`}
            slotProps={{ htmlInput: { maxLength: PAYOUT_CYCLE_REASON_MAX, 'data-testid': 'change-cycle-reason' } }}
          />
          {error && (
            <Alert severity="error" data-testid="change-cycle-error">
              {error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={loading}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form="change-cycle-form" variant="contained" loading={loading} data-testid="change-cycle-save">
          {t('finance.userPayoutCycles.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
