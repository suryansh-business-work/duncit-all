import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { makePayrollReleaseSchema } from '@duncit/forms/schemas';
import { HR_PAYROLL_LIMITS, formatMonthKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import PayDateField from './PayDateField';
import ReleaseConfirmStep from './ReleaseConfirmStep';
import ReleaseFiguresSummary from './ReleaseFiguresSummary';
import type { ReleasePayrollFormProps, ReleasePayrollValues } from './release-payroll.types';

/**
 * Release an approved payroll: choose the pay date (today up to the release
 * limit ahead, defaulting to the scheduled pay day when that is not past) and
 * an optional note, see what will be paid, then confirm on a second step.
 * Nothing is sent until that confirmation. Mounted only while asked for.
 */
export default function ReleasePayrollForm({
  month,
  today,
  scheduledPayDate,
  figures,
  busy,
  errorMessage,
  onClose,
  onSubmit,
}: Readonly<ReleasePayrollFormProps>) {
  const { t, locale } = useTranslation();
  const titleId = useId();
  const [pending, setPending] = useState<ReleasePayrollValues | null>(null);
  const { control, handleSubmit } = useForm<ReleasePayrollValues>({
    defaultValues: { pay_on: scheduledPayDate > today ? scheduledPayDate : today, note: '' },
    resolver: zodResolver(makePayrollReleaseSchema(t, today)),
  });
  const vars = { vars: { month: formatMonthKey(month, locale) } };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>
        {pending ? t('financePayroll.release.confirmTitle', vars) : t('financePayroll.release.title', vars)}
      </DialogTitle>
      {pending ? (
        <ReleaseConfirmStep
          values={pending}
          figures={figures}
          today={today}
          busy={busy}
          errorMessage={errorMessage}
          onBack={() => setPending(null)}
          onConfirm={() => onSubmit(pending)}
        />
      ) : (
        <form noValidate onSubmit={handleSubmit(setPending)}>
          <DialogContent dividers>
            <Stack spacing={2}>
              <DialogContentText>{t('financePayroll.release.intro')}</DialogContentText>
              <PayDateField control={control} today={today} />
              <RhfTextField
                control={control}
                name="note"
                label={t('financePayroll.release.note')}
                hint={t('financePayroll.release.noteHint')}
                multiline
                minRows={2}
                slotProps={{ htmlInput: { maxLength: HR_PAYROLL_LIMITS.noteMax } }}
              />
              <ReleaseFiguresSummary figures={figures} />
            </Stack>
          </DialogContent>
          <DialogActions>
            <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
            <DuncitButton type="submit" variant="contained">
              {t('financePayroll.release.review')}
            </DuncitButton>
          </DialogActions>
        </form>
      )}
    </Dialog>
  );
}
