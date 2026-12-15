import { useCallback, useRef, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { DateWindowForm, windowEndingToday, type DateWindowValues } from '../../msg91-otp/date-window';
import CallDrawer from '../drawer';
import VobizCreditCard from '../VobizCreditCard';
import { NO_NUMBER_FILTER, NumberFilterForm, type NumberFilterValues } from './number-filter';
import RecordsSummary from './RecordsSummary';
import RecordsTable from './RecordsTable';
import { useCallLookup } from './useCallLookup';
import { useVobizRecords } from './useVobizRecords';

/** The widest window of records one load asks Vobiz for, in days. */
export const VOBIZ_MAX_DAYS = 90;

/**
 * Calls › Vobiz Account: the credit and price tier, then Vobiz's own call
 * records for a window of days and, optionally, one caller or callee number,
 * with a link to the CRM call each belongs to.
 */
export default function VobizAccountPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateWindowValues>(() => windowEndingToday(7));
  const [numbers, setNumbers] = useState<NumberFilterValues>(NO_NUMBER_FILTER);
  const refetchRef = useRef<(() => void) | null>(null);
  const { fetchRows, page } = useVobizRecords(range, numbers);
  const lookup = useCallLookup();

  // "Load" on the same days re-reads Vobiz: records arrive while the page is open.
  const onRange = useCallback(
    (next: DateWindowValues) => {
      if (next.start === range.start && next.end === range.end) refetchRef.current?.();
      else setRange(next);
    },
    [range]
  );

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('tech.calls.vobizTitle')} subtitle={t('tech.calls.vobizSubtitle')} />
      <VobizCreditCard />
      <Typography variant="h6" component="h2">
        {t('tech.calls.recordsTitle')}
      </Typography>
      <DateWindowForm
        initial={range}
        maxDays={VOBIZ_MAX_DAYS}
        busy={false}
        onSubmit={onRange}
        tooWideKey="tech.calls.rangeTooWide"
      />
      <NumberFilterForm initial={numbers} onSubmit={setNumbers} />
      <RecordsSummary page={page} />
      <RecordsTable fetchRows={fetchRows} refetchRef={refetchRef} onOpenCall={lookup.open} />
      <CallDrawer log={lookup.log} onClose={lookup.close} onUpdated={lookup.update} />
    </Stack>
  );
}
