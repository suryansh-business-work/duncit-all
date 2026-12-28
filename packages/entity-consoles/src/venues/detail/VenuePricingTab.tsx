import { useApolloClient, useMutation } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { BookingOffersCard, VenuePricingPartEditor } from '@duncit/availability-calendar';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import PricingInclusionCard from '../../shared/PricingInclusionCard';
import { useConsoleAccess } from '../../shared/useConsoleAccess';
import { SET_VENUE_PRICING_INCLUSION } from '../editor/queries';
import { VENUE_DETAIL, type AdminVenueDetail } from './queries';

type Props = Readonly<{
  venue: Pick<
    AdminVenueDetail,
    'id' | 'venue_gst_inclusive' | 'venue_commission_inclusive' | 'offer_min_guests' | 'offer_response_hours' | 'settings'
  >;
}>;

/**
 * What the venue charges, set here for its owner: Finance's pricing switches,
 * then the owner's own Fees & Minimum Spend and Price Rules — the Partners
 * console's cards, saving through the same writes and the same rules.
 */
export default function VenuePricingTab({ venue }: Props) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { canGovern } = useConsoleAccess();
  const [save, { loading }] = useMutation(SET_VENUE_PRICING_INCLUSION);
  const { offers } = venue.settings;
  const { offer_min_guests, offer_response_hours } = venue;

  return (
    <Stack spacing={2.5}>
      <PricingInclusionCard
        level="VENUE"
        own={venue}
        canGovern={canGovern}
        saving={loading}
        onSave={(input) => save({ variables: { venue_doc_id: venue.id, input } })}
        idPrefix="venue-pricing-inclusion"
      />
      {offers && offer_min_guests !== undefined && offer_response_hours !== undefined && (
        <BookingOffersCard
          venue={{ id: venue.id, offer_min_guests, offer_response_hours, settings: { offers } }}
          onSaved={async (message) => {
            notifySuccess(message);
            await client.refetchQueries({ include: [VENUE_DETAIL] });
          }}
        />
      )}
      {(['fees', 'rules'] as const).map((part) => (
        <Card key={part} variant="outlined" data-testid={`venue-console-${part}`}>
          <CardContent>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1.5 }}>
              {t(part === 'fees' ? 'mweb.studioOptions.venueFees' : 'mweb.studioOptions.priceRules')}
            </Typography>
            <VenuePricingPartEditor venueId={venue.id} part={part} />
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}
