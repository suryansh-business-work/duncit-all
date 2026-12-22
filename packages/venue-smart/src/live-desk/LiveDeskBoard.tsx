import { Box, Stack } from '@mui/material';
import { anyVenueCameraOn, VENUE_SMART_FLAGS } from '@duncit/utils';
import type { SmartFlags } from '../common/flags';
import { DEFAULT_INSIGHT_PERIOD } from '../insights/insightWindow';
import { useInsightWindow } from '../insights/useInsightWindow';
import LiveDeskCamera from './LiveDeskCamera';
import LiveDeskHeader from './LiveDeskHeader';
import LiveKpis from './LiveKpis';
import OrdersWaiting from './OrdersWaiting';
import SalesPanel from './SalesPanel';
import TableOccupancy from './TableOccupancy';
import { useLiveDeskData } from './useLiveDeskData';

interface Props {
  venueId: string;
  isOn: SmartFlags['isOn'];
}

/** A wide column for the picture and the sales, a narrow one for the tables and the orders; one column on a phone. */
const ROW = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, alignItems: 'stretch' } as const;

/**
 * Today at the picked venue, each part on its own flag: guests inside and
 * visitors (footfall), tables in use and the table boxes (tables), sales
 * (reports), waiting orders (kitchen orders) and the live camera (either
 * camera kind). A part whose flag is off is not drawn and asks the server for nothing.
 */
export default function LiveDeskBoard({ venueId, isOn }: Readonly<Props>) {
  const { window, timeZone } = useInsightWindow(DEFAULT_INSIGHT_PERIOD);
  const reads = {
    footfall: isOn(VENUE_SMART_FLAGS.FOOTFALL),
    tables: isOn(VENUE_SMART_FLAGS.TABLES),
    sales: isOn(VENUE_SMART_FLAGS.REPORTS),
    orders: isOn(VENUE_SMART_FLAGS.KITCHEN_ORDERS),
  };
  const data = useLiveDeskData({ venueId, window, timeZone, reads });
  return (
    <Stack spacing={2} data-testid="live-desk">
      <LiveDeskHeader />
      <LiveKpis data={data} on={reads} />
      <Box sx={ROW}>
        {anyVenueCameraOn(isOn) ? <LiveDeskCamera venueId={venueId} /> : <Box />}
        {reads.tables ? <TableOccupancy read={data.tables} withQr={isOn(VENUE_SMART_FLAGS.TABLE_QR)} /> : <Box />}
      </Box>
      <Box sx={ROW}>
        {reads.sales ? <SalesPanel read={data.sales} /> : <Box />}
        {reads.orders ? <OrdersWaiting read={data.orders} /> : <Box />}
      </Box>
    </Stack>
  );
}
