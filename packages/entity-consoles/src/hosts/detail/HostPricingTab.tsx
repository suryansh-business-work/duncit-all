import { useMutation } from '@apollo/client/react';
import type { VenuePricingInclusion } from '@duncit/utils';
import PricingInclusionCard from '../../shared/PricingInclusionCard';
import { useConsoleAccess } from '../../shared/useConsoleAccess';
import { SET_HOST_PRICING_INCLUSION, type HostDetail } from '../queries';

type Props = Readonly<{ host: Pick<HostDetail, 'id' | 'user_id' | 'venue_gst_inclusive' | 'venue_commission_inclusive'> }>;

/**
 * The host's own venue-offer pricing switches. They live on the host's USER
 * account, so the save answers with the switches alone; they are written over
 * the host this page has read.
 */
export default function HostPricingTab({ host }: Props) {
  const { canGovern } = useConsoleAccess();
  const [save, { loading }] = useMutation<{ setHostPricingInclusion: VenuePricingInclusion }>(SET_HOST_PRICING_INCLUSION, {
    update(cache, { data }) {
      const saved = data?.setHostPricingInclusion;
      if (!saved) return;
      cache.modify({
        id: cache.identify({ __typename: 'Host', id: host.id }),
        fields: {
          venue_gst_inclusive: () => saved.venue_gst_inclusive,
          venue_commission_inclusive: () => saved.venue_commission_inclusive,
        },
      });
    },
  });

  return (
    <PricingInclusionCard
      level="HOST"
      own={host}
      canGovern={canGovern}
      saving={loading}
      onSave={(input) => save({ variables: { user_id: host.user_id, input } })}
      idPrefix="host-pricing-inclusion"
    />
  );
}
