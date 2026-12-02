import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { crmFormatDuration } from '@duncit/utils';
import MetricList from '../MetricList';
import { costText, percentText } from '../labels';
import type { VobizRecordPage } from '../queries';

/** Vobiz's totals for the whole window, or why Vobiz could not answer. */
export default function RecordsSummary({ page }: Readonly<{ page: VobizRecordPage | null }>) {
  const { t } = useTranslation();
  if (!page) return null;
  if (page.error) return <Alert severity="warning">{t('tech.calls.readError', { vars: { error: page.error } })}</Alert>;
  const { summary } = page;
  return (
    <MetricList
      items={[
        { label: t('tech.calls.summaryCalls'), value: summary.total_calls.toLocaleString() },
        {
          label: t('tech.calls.summaryAnswered'),
          value: t('tech.calls.statAnsweredValue', {
            vars: {
              answered: summary.answered_calls.toLocaleString(),
              rate: percentText(summary.answered_calls, summary.total_calls),
            },
          }),
        },
        { label: t('tech.calls.summaryCost'), value: costText(summary.total_cost, page.rows[0]?.currency) },
        { label: t('tech.calls.summaryBillable'), value: crmFormatDuration(summary.billable_seconds) },
      ]}
    />
  );
}
