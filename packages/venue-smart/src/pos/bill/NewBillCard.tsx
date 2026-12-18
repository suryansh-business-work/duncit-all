import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import type { VenuePosOrderType } from '@duncit/gql-types';
import { useVenueSmartCopy } from '../shared/copy';
import { ORDER_TYPE_KEY, ORDER_TYPES } from './orderType';

interface Props {
  type: VenuePosOrderType;
  onType: (type: VenuePosOrderType) => void;
}

/** No bill on the desk yet: how the next one starts, and what to do. */
export default function NewBillCard({ type, onType }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  return (
    <Stack spacing={1.5} data-testid="pos-new-bill">
      <Typography variant="h6" component="h2">
        {t('venueSmartWebPos.bill.newBill')}
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={type}
        onChange={(_, next: VenuePosOrderType | null) => {
          if (next) onType(next);
        }}
        aria-label={t('venueSmartWebPos.bill.type')}
      >
        {ORDER_TYPES.map((each) => (
          <ToggleButton key={each} value={each} data-testid={`pos-type-${each}`}>
            {t(ORDER_TYPE_KEY[each])}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Typography variant="body2" color="text.secondary">
        {t('venueSmartWebPos.bill.newBillHint')}
      </Typography>
    </Stack>
  );
}
