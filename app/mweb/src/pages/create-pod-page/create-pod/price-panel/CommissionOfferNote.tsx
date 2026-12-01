import { Alert } from '@mui/material';
import CelebrationIcon from '@mui/icons-material/Celebration';
import { appliedCommissionOfferNote } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';
import type { EarningsProjection } from './queries';

interface Props {
  projection: EarningsProjection;
  money: (rupees: number) => string;
}

/** The commission offer this pod would be created with, and what it adds to the
 * host's earnings. Native twin: CommissionOfferNote. */
export default function CommissionOfferNote({ projection, money }: Readonly<Props>) {
  const { t } = useTranslation();
  const note = appliedCommissionOfferNote(projection, t, money);
  if (!note) return null;
  return (
    <Alert severity="success" icon={<CelebrationIcon fontSize="small" />} sx={{ py: 0.25 }} data-testid="price-panel-commission-offer">
      {note}
    </Alert>
  );
}
