import { useQuery } from '@apollo/client/react';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { downloadTextFile, venueReportCsv, venueReportLines } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useCurrencySymbol } from '../common/useCurrencySymbol';
import { showPaise } from '../pos/shared/money';
import { WEB_FLOOR_STATS, WEB_FOOTFALL, WEB_SALES_REPORT } from './insights.documents';
import { floorVars, footfallVars, salesVars, type InsightWindow } from './insightWindow';

interface Props {
  venueId: string;
  window: InsightWindow;
  timeZone: string;
  /** The parts the page shows; a part whose feature is off is left out of the file. */
  withFootfall: boolean;
  withFloor: boolean;
}

/**
 * Download report: the shown figures as a spreadsheet. It reads what the cards
 * above already loaded, never asking again, and shows once every one of them is in.
 */
export default function DownloadReport({ venueId, window, timeZone, withFootfall, withFloor }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { formatDay } = useDateFormat();
  const symbol = useCurrencySymbol();
  const sales = useQuery(WEB_SALES_REPORT, { variables: salesVars(venueId, window, timeZone), fetchPolicy: 'cache-only' }).data?.venueSalesReport;
  const footfall = useQuery(WEB_FOOTFALL, { variables: footfallVars(venueId, window, timeZone), fetchPolicy: 'cache-only', skip: !withFootfall }).data?.venueFootfall;
  const floor = useQuery(WEB_FLOOR_STATS, { variables: floorVars(venueId, window), fetchPolicy: 'cache-only', skip: !withFloor }).data?.venueFloorStats;
  if (!sales || (withFootfall && !footfall) || (withFloor && !floor)) return null;
  const { from, to } = window.days;
  const oneDay = from === to;
  const days = oneDay ? from : [from, to].join('-');
  const download = () => {
    const title = t(`venueSmartCameras.insights.report.${oneDay ? 'title' : 'titleRange'}`, { vars: { from: formatDay(from), to: formatDay(to) } });
    const lines = venueReportLines(t, { sales, footfall, floor }, (paise) => showPaise(paise, symbol));
    downloadTextFile(venueReportCsv(t, title, lines), `venue-report-${days}.csv`, 'text/csv');
  };
  return (
    <PinnedAction testId="report-download-bar">
      <DuncitButton variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={download} sx={{ alignSelf: 'flex-start' }} data-testid="report-download">
        {t('venueSmartCameras.insights.report.download')}
      </DuncitButton>
    </PinnedAction>
  );
}
