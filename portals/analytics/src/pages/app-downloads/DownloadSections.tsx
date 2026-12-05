import { Stack } from '@mui/material';
import SyncLogTable from '../app-insights/SyncLogTable';
import BreakdownTables from './BreakdownTables';
import ConversionPanel from './ConversionPanel';
import DailyTable from './DailyTable';
import SummaryTable from './SummaryTable';
import type { DownloadPlatform } from './queries';

interface Props {
  from: string;
  to: string;
  platform: DownloadPlatform | null;
}

/** Everything under the dashboard: the presets, the conversion estimates, the days (CSV), the breakdowns and the sync log. */
export default function DownloadSections({ from, to, platform }: Readonly<Props>) {
  return (
    <Stack spacing={3} data-testid="app-downloads-sections">
      <SummaryTable platform={platform} />
      <ConversionPanel from={from} to={to} platform={platform} />
      <DailyTable from={from} to={to} platform={platform} />
      <BreakdownTables from={from} to={to} platform={platform} />
      <SyncLogTable store={null} />
    </Stack>
  );
}
