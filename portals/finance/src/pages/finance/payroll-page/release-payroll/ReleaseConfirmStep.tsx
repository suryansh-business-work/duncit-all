import { Alert, DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import PaymentsIcon from '@mui/icons-material/Payments';
import { DuncitButton } from '@duncit/buttons';
import { formatMoney } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ReleaseFigures, ReleasePayrollValues } from './release-payroll.types';

interface Props {
  values: ReleasePayrollValues;
  figures: ReleaseFigures;
  today: string;
  busy: boolean;
  errorMessage?: string | null;
  onBack: () => void;
  onConfirm: () => void;
}

/**
 * The second, explicit step: releasing moves money, so the count, the total
 * and the pay date are repeated in one sentence before the only button that
 * sends the release.
 */
export default function ReleaseConfirmStep({ values, figures, today, busy, errorMessage, onBack, onConfirm }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  return (
    <>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="warning">
            {t('financePayroll.release.confirmText', {
              vars: {
                count: figures.count,
                amount: formatMoney(figures.net, { decimals: 2 }),
                date: formatDay(values.pay_on),
              },
            })}
          </Alert>
          {values.pay_on === today ? <Typography variant="body2">{t('financePayroll.release.confirmToday')}</Typography> : null}
          {figures.held > 0 ? (
            <Typography variant="body2">{t('financePayroll.release.heldExcluded', { vars: { count: figures.held } })}</Typography>
          ) : null}
          {values.note ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('financePayroll.release.confirmNote', { vars: { note: values.note } })}
            </Typography>
          ) : null}
          {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the step replaced the button that had focus; it lands on the SAFE action (WCAG 2.4.3 / 3.3.4) */}
        <DuncitButton onClick={onBack} disabled={busy} autoFocus>
          {t('financePayroll.release.back')}
        </DuncitButton>
        <DuncitButton variant="contained" color="warning" startIcon={<PaymentsIcon />} loading={busy} onClick={onConfirm}>
          {t('financePayroll.release.confirm')}
        </DuncitButton>
      </DialogActions>
    </>
  );
}
