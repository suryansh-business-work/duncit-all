import { useMutation } from '@apollo/client/react';
import PricingInclusionCard from '../../shared/PricingInclusionCard';
import { useConsoleAccess } from '../../shared/useConsoleAccess';
import { SET_VENUE_PRICING_INCLUSION } from '../editor/queries';
import type { AdminVenueDetail } from './queries';

type Props = Readonly<{ venue: Pick<AdminVenueDetail, 'id' | 'venue_gst_inclusive' | 'venue_commission_inclusive'> }>;

/** The venue's own venue-offer pricing switches. The save answers with the Venue, so the page's read updates in place. */
export default function VenuePricingTab({ venue }: Props) {
  const { canGovern } = useConsoleAccess();
  const [save, { loading }] = useMutation(SET_VENUE_PRICING_INCLUSION);

  return (
    <PricingInclusionCard
      level="VENUE"
      own={venue}
      canGovern={canGovern}
      saving={loading}
      onSave={(input) => save({ variables: { venue_doc_id: venue.id, input } })}
      idPrefix="venue-pricing-inclusion"
    />
  );
}
