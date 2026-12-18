import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import type { VenuePosOrderType } from '@duncit/gql-types';
import { useVenueSmartCopy } from '../shared/copy';
import DineInFields from './DineInFields';
import { ORDER_TYPE_KEY, ORDER_TYPES, type NewBill } from './orderType';

interface Props {
  venueId: string;
  bill: NewBill;
  onBill: (bill: NewBill) => void;
  /** Tables is switched on: a dine-in bill can start on one. */
  withTables: boolean;
}

/** No bill on the desk yet: how the next one starts, and what to do. */
export default function NewBillCard({ venueId, bill, onBill, withTables }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  return (
    <Stack spacing={1.5} data-testid="pos-new-bill">
      <Typography variant="h6" component="h2">
        {t('venueSmartWebPos.bill.newBill')}
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={bill.type}
        onChange={(_, next: VenuePosOrderType | null) => {
          if (next) onBill({ ...bill, type: next });
        }}
        aria-label={t('venueSmartWebPos.bill.type')}
      >
        {ORDER_TYPES.map((each) => (
          <ToggleButton key={each} value={each} data-testid={`pos-type-${each}`}>
            {t(ORDER_TYPE_KEY[each])}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {bill.type === 'DINE_IN' ? <DineInFields venueId={venueId} withTables={withTables} bill={bill} onBill={onBill} /> : null}
      <Typography variant="body2" color="text.secondary">
        {t('venueSmartWebPos.bill.newBillHint')}
      </Typography>
    </Stack>
  );
}
