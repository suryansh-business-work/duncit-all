import { Stack } from '@mui/material';
import ChairIcon from '@mui/icons-material/TableRestaurant';
import GroupsIcon from '@mui/icons-material/Groups';
import PaymentsIcon from '@mui/icons-material/Payments';
import DirectionsWalkIcon from '@mui/icons-material/DirectionsWalk';
import { useFloorCopy } from '../common/copy';
import { useCurrencySymbol } from '../common/useCurrencySymbol';
import { showPaise } from '../pos/shared/money';
import KpiTile from './KpiTile';
import type { useLiveDeskData } from './useLiveDeskData';

type Data = ReturnType<typeof useLiveDeskData>;

interface Props {
  data: Data;
  /** Which parts the venue has on: a tile of a part that is off is not drawn. */
  on: { footfall: boolean; tables: boolean; sales: boolean };
}

/** People inside, visitors so far, tables in use and what has sold today: the four figures of the desk's top row. */
export default function LiveKpis({ data, on }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const symbol = useCurrencySymbol();
  const { footfall, tables, sales } = data;
  const floor = tables.data?.tables;
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }} data-testid="live-kpis">
      {on.footfall ? (
        <>
          <KpiTile
            testId="kpi-inside"
            icon={<GroupsIcon />}
            label={t('venueSmartWebFloor.liveDesk.kpi.inside')}
            value={footfall.data ? String(footfall.data.inside_now) : undefined}
            failed={Boolean(footfall.error) && !footfall.data}
            onRetry={footfall.retry}
          />
          <KpiTile
            testId="kpi-visitors"
            icon={<DirectionsWalkIcon />}
            label={t('venueSmartWebFloor.liveDesk.kpi.visitors')}
            value={footfall.data ? String(footfall.data.total_in) : undefined}
            failed={Boolean(footfall.error) && !footfall.data}
            onRetry={footfall.retry}
          />
        </>
      ) : null}
      {on.tables ? (
        <KpiTile
          testId="kpi-tables"
          icon={<ChairIcon />}
          label={t('venueSmartWebFloor.liveDesk.kpi.tables')}
          value={floor ? t('venueSmartWebFloor.liveDesk.kpi.tablesOf', { vars: { used: floor.filter((table) => table.status === 'IN_USE').length, total: floor.length } }) : undefined}
          failed={Boolean(tables.error) && !tables.data}
          onRetry={tables.retry}
        />
      ) : null}
      {on.sales ? (
        <KpiTile
          testId="kpi-sales"
          icon={<PaymentsIcon />}
          label={t('venueSmartWebFloor.liveDesk.kpi.sales')}
          value={sales.data ? showPaise(sales.data.total_paise, symbol) : undefined}
          failed={Boolean(sales.error) && !sales.data}
          onRetry={sales.retry}
        />
      ) : null}
    </Stack>
  );
}
