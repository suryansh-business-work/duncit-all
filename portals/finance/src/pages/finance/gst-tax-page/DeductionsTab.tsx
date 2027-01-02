import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import TaxDeductionForm, { type TaxDeductionOutput, type TaxDeductionValues } from './tax-deductions-form';
import {
  TAX_SETTINGS,
  UPDATE_TAX_SETTINGS,
  type TaxSettingsData,
  type TaxSettingsRow,
  type UpdateTaxSettingsData,
  type UpdateTaxSettingsVars,
} from './taxQueries';

const valuesOf = (row: TaxSettingsRow): TaxDeductionValues => ({
  tds_enabled: row.tds_enabled,
  tds_rate_pct: String(row.tds_rate_pct),
  tds_no_pan_rate_pct: String(row.tds_no_pan_rate_pct),
  tds_threshold: String(row.tds_threshold),
  tds_catch_up: row.tds_catch_up,
  tds_payout_kinds: [...row.tds_payout_kinds],
  tcs_enabled: row.tcs_enabled,
  tcs_rate_pct: String(row.tcs_rate_pct),
  tcs_payout_kinds: [...row.tcs_payout_kinds],
  host_base: row.host_base,
  ca_confirmation: row.ca_confirmation,
});

/** The form, once the saved rules are read. */
function Loaded({ settings }: Readonly<{ settings: TaxSettingsRow }>) {
  const { t } = useTranslation();
  const [save, { loading: busy }] = useMutation<UpdateTaxSettingsData, UpdateTaxSettingsVars>(UPDATE_TAX_SETTINGS, {
    refetchQueries: [{ query: TAX_SETTINGS }],
    awaitRefetchQueries: true,
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const values = useMemo(() => valuesOf(settings), [settings]);

  const submit = async (input: TaxDeductionOutput) => {
    setErrorMessage(null);
    try {
      await save({ variables: { input } });
      notifySuccess(t('finance.taxDeductions.saved'));
    } catch (error) {
      setErrorMessage(parseApiError(error));
      logs.portal.finance.warn('GstTaxPage', 'saveTaxDeductions', { error });
    }
  };

  return (
    <Stack spacing={2}>
      <Alert severity="warning">{t('finance.taxDeductions.caWarning')}</Alert>
      {!settings.has_tan && <Alert severity="info">{t('finance.taxDeductions.tanMissing')}</Alert>}
      {!settings.has_gstin && <Alert severity="info">{t('finance.taxDeductions.gstinMissing')}</Alert>}
      <TaxDeductionForm values={values} busy={busy} errorMessage={errorMessage} onSubmit={submit} />
    </Stack>
  );
}

export default function DeductionsTab() {
  const { t } = useTranslation();
  const { data, error } = useQuery<TaxSettingsData>(TAX_SETTINGS, { fetchPolicy: 'cache-and-network' });
  if (data) return <Loaded settings={data.taxDeductionSettings} />;
  if (error) return <Alert severity="error">{parseApiError(error, t('finance.taxDeductions.loadFailed'))}</Alert>;
  return (
    <Box sx={{ p: 3, textAlign: 'center' }} role="status" aria-label={t('finance.taxDeductions.loading')}>
      <CircularProgress size={24} />
    </Box>
  );
}
