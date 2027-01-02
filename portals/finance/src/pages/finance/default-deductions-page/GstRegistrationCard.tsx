import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, CircularProgress, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import GstRegistrationForm, { type GstRegistrationFormProps, type GstRegistrationOutput, type GstRegistrationValues } from './gst-registration-form';
import {
  GST_REGISTRATION,
  UPDATE_GST_REGISTRATION,
  type GstRegistrationData,
  type GstRegistrationRow,
  type UpdateGstRegistrationData,
  type UpdateGstRegistrationVars,
} from './queries';

/** What new bills are charged right now, as the server works it out. */
function ChargingNow({ row }: Readonly<{ row: GstRegistrationRow }>) {
  const { t } = useTranslation();
  if (row.collecting_without_gstin) {
    return <Alert severity="warning">{t('finance.gstRegistration.noGstinWarning')}</Alert>;
  }
  return (
    <Alert severity="info">
      {row.effective_gst_pct > 0
        ? t('finance.gstRegistration.chargingNow', { vars: { pct: row.effective_gst_pct } })
        : t('finance.gstRegistration.notCharging')}
    </Alert>
  );
}

/** The stored reading and the form that opens on it. */
function Loaded({ row, busy, errorMessage, onSubmit }: Readonly<{ row: GstRegistrationRow } & Omit<GstRegistrationFormProps, 'values'>>) {
  const values = useMemo<GstRegistrationValues>(() => ({ registered: row.registered, gstin: row.gstin, gst_pct: row.gst_pct }), [row]);
  return (
    <Box sx={{ mt: 2 }}>
      <ChargingNow row={row} />
      <GstRegistrationForm values={values} busy={busy} errorMessage={errorMessage} onSubmit={onSubmit} />
    </Box>
  );
}

/**
 * Finance › Default Deductions › GST: whether Duncit is GST-registered, its
 * GSTIN and the rate on tickets. While registration is off no GST is charged
 * and invoices carry no GSTIN. Saved through updateGstRegistration; every
 * booking freezes the rate it was charged, so a change reaches new bills only.
 */
export default function GstRegistrationCard({ onSaved }: Readonly<{ onSaved?: () => void }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<GstRegistrationData>(GST_REGISTRATION, { fetchPolicy: 'cache-and-network' });
  const [save, { loading: saving }] = useMutation<UpdateGstRegistrationData, UpdateGstRegistrationVars>(UPDATE_GST_REGISTRATION, {
    // GstRegistration has no id to normalise on, so the card re-reads what the server stored.
    refetchQueries: [{ query: GST_REGISTRATION }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);

  const row = data?.gstRegistration;

  const submit = async (output: GstRegistrationOutput) => {
    setSaveError(null);
    try {
      await save({ variables: { input: { registered: output.registered, gstin: output.gstin, gst_pct: output.gst_pct } } });
      notifySuccess(t('finance.gstRegistration.saved'));
      onSaved?.();
    } catch (error_) {
      setSaveError(parseApiError(error_));
      logs.portal.finance.warn('GstRegistrationCard', 'save', { error: error_ });
    }
  };

  return (
    <Card variant="outlined" data-testid="gst-registration">
      <CardContent>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('finance.gstRegistration.title')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('finance.gstRegistration.subtitle')}
        </Typography>
        {loading && !row && (
          <Box sx={{ p: 3, textAlign: 'center' }} role="status" aria-label={t('finance.gstRegistration.loading')}>
            <CircularProgress size={24} />
          </Box>
        )}
        {error && !row && (
          <Alert
            severity="error"
            sx={{ mt: 2 }}
            action={
              <DuncitButton
                color="inherit"
                size="small"
                // A failed retry is not lost: the query's own `error` keeps this alert up with the new reason.
                onClick={() => {
                  refetch().catch(() => undefined);
                }}
              >
                {t('shell.common.retry')}
              </DuncitButton>
            }
          >
            {parseApiError(error, t('finance.gstRegistration.loadFailed'))}
          </Alert>
        )}
        {row && <Loaded row={row} busy={saving} errorMessage={saveError} onSubmit={submit} />}
      </CardContent>
    </Card>
  );
}
