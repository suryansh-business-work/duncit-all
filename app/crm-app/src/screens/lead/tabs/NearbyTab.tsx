import { useState } from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StateView } from '@/components/StateView';
import type { NearbyMap } from '@/features/nearby/nearbyTypes';
import { CrmAppNearbyForLeadDocument } from '@/graphql/strategicNearby';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { NearbyPanel } from './nearby/NearbyPanel';
import { DetailCard } from './parts/DetailCard';
import type { LeadTabProps } from './parts/tabTypes';

function LeadNearby({ kind, id }: Readonly<Pick<LeadTabProps, 'kind' | 'id'>>) {
  const { t } = useTranslation();
  const query = useGqlQuery(
    CrmAppNearbyForLeadDocument,
    { lead_type: kind, lead_id: id },
    { fallbackError: t('strategic.loadFailed') },
  );
  // What a search here answered is newer than what was read when the tab opened.
  const [found, setFound] = useState<NearbyMap | null>(null);
  const map = found ?? query.data?.strategicNearbyForLead;
  if (!map) {
    return <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />;
  }
  return <NearbyPanel map={map} onMap={setFound} />;
}

/**
 * The portal's Nearby tab, on every lead: hosts, venues, creators and
 * communities Duncit already has around it. Opening it looks for nothing new.
 * Its own error boundary keeps it from taking the lead page down.
 */
export function NearbyTab({ kind, id }: Readonly<LeadTabProps>) {
  const { t } = useTranslation();
  return (
    <DetailCard
      title={t('strategic.nearby.title')}
      subtitle={t('strategic.nearby.leadIntro')}
      icon="travel-explore"
      testID="lead-nearby-tab"
    >
      <ErrorBoundary route="LeadNearbyTab">
        <LeadNearby key={`${kind}|${id}`} kind={kind} id={id} />
      </ErrorBoundary>
    </DetailCard>
  );
}
