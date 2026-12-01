import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle, Stack, Typography } from '@mui/material';
import CelebrationIcon from '@mui/icons-material/Celebration';
import { useDateFormat } from '@duncit/app-settings';
import { commissionOffersFor, describeCommissionOffer, type CommissionOfferKind, type MyCommissionOffer } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import ErrorBoundary from '../ErrorBoundary';
import { MY_COMMISSION_OFFERS } from './queries';

interface Props {
  /** A host's own offers, or one venue's. */
  kind: CommissionOfferKind;
  venueId?: string | null;
}

function Banner({ kind, venueId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { data } = useQuery<{ myCommissionOffers: MyCommissionOffer[] }>(MY_COMMISSION_OFFERS, { fetchPolicy: 'cache-and-network' });
  const offers = commissionOffersFor(data?.myCommissionOffers, kind, venueId);
  if (offers.length === 0) return null;
  return (
    <Stack spacing={1} data-testid="commission-offer-banner" aria-live="polite">
      {offers.map((offer) => {
        const copy = describeCommissionOffer(offer, t, formatDate);
        return (
          <Alert key={copy.id} severity="success" icon={<CelebrationIcon fontSize="inherit" />} data-testid="commission-offer-banner-row">
            <AlertTitle>{copy.title}</AlertTitle>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {copy.benefit}
            </Typography>
            {copy.description && <Typography variant="body2">{copy.description}</Typography>}
            <Typography variant="caption">
              {copy.remaining} · {copy.when}
            </Typography>
          </Alert>
        );
      })}
    </Stack>
  );
}

/**
 * The Loyalty commission offers a host (or a venue) holds: what Duncit does not
 * charge, on how many pods and until when. Nothing without one — and nothing on
 * a failed read either, since the pod still gets the offer. Its own boundary: a
 * fault here must never take the page down. Native twin:
 * components/commission-offer/CommissionOfferBanner.
 */
export default function CommissionOfferBanner(props: Readonly<Props>) {
  return (
    <ErrorBoundary>
      <Banner {...props} />
    </ErrorBoundary>
  );
}
