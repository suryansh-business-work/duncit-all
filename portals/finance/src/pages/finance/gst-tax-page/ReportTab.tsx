import { useState } from 'react';
import { useLazyQuery, useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, startOfMonth, subMonths } from 'date-fns';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { downloadBase64File, parseApiError } from '@duncit/utils';
import { fmt } from '../payment-logs-page/helpers';
import TotalsStrip from '../payment-logs-page/TotalsStrip';
import ReportTable from './tax-report/ReportTable';
import { TAX_REPORT, TAX_REPORT_FILE, type TaxReportData, type TaxReportFileData, type TaxReportVars } from './taxQueries';

/** What was withheld in a month, for the returns. Opens on last month: that is the one being filed. */
export default function ReportTab() {
  const { t } = useTranslation();
  const [picked, setPicked] = useState(() => startOfMonth(subMonths(new Date(), 1)));
  const month = format(picked, 'yyyy-MM');
  const { data, loading, error } = useQuery<TaxReportData, TaxReportVars>(TAX_REPORT, {
    variables: { month },
    fetchPolicy: 'cache-and-network',
  });
  const [fetchFile, { loading: downloading }] = useLazyQuery<TaxReportFileData, TaxReportVars>(TAX_REPORT_FILE, {
    fetchPolicy: 'network-only',
  });
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const report = data?.taxDeductionReport;

  const download = async () => {
    setDownloadError(null);
    try {
      const result = await fetchFile({ variables: { month } });
      if (result.error) throw result.error;
      const file = result.data?.taxDeductionReportFile;
      if (file) downloadBase64File(file.content_base64, file.filename, file.mime);
    } catch (failure) {
      setDownloadError(parseApiError(failure, t('finance.taxDeductions.report.downloadFailed')));
      logs.portal.finance.warn('GstTaxPage', 'downloadTaxReport', { error: failure });
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <DatePicker
          label={t('finance.taxDeductions.report.month')}
          views={['year', 'month']}
          openTo="month"
          value={picked}
          disableFuture
          onChange={(value) => {
            if (value && isValid(value)) setPicked(value);
          }}
          slotProps={{ textField: { size: 'small' } }}
        />
        <DuncitButton variant="outlined" startIcon={<DownloadIcon />} loading={downloading} onClick={download}>
          {t('finance.taxDeductions.report.download')}
        </DuncitButton>
      </Stack>
      {downloadError && <Alert severity="error">{downloadError}</Alert>}
      {error && <Alert severity="error">{parseApiError(error, t('finance.taxDeductions.report.loadFailed'))}</Alert>}
      {loading && !report && <CircularProgress size={24} aria-label={t('finance.taxDeductions.loading')} />}
      {report && (
        <>
          <TotalsStrip
            testId="finance-tax-totals"
            totals={[
              { key: 'taxable', label: t('finance.taxDeductions.report.totalTaxable'), value: fmt(report.taxable_total) },
              { key: 'tds', label: t('finance.taxDeductions.report.totalTds'), value: fmt(report.tds_total) },
              { key: 'tcs', label: t('finance.taxDeductions.report.totalTcs'), value: fmt(report.tcs_total) },
            ]}
          />
          <ReportTable rows={report.rows} />
        </>
      )}
    </Stack>
  );
}
