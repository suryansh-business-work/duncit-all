import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StateView } from '@/components/StateView';
import { STRATEGIC_TYPE_OF, type StrategicType } from '@/features/strategic/strategicTypes';
import { CrmAppStrategicLeadNetworkDocument } from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailCard } from './parts/DetailCard';
import type { LeadTabProps } from './parts/tabTypes';
import { NetworkPanel } from './strategic/NetworkPanel';

function LeadNetwork({ type, id }: Readonly<{ type: StrategicType; id: string }>) {
  const { t } = useTranslation();
  const query = useGqlQuery(
    CrmAppStrategicLeadNetworkDocument,
    { type, lead_id: id },
    { fallbackError: t('strategic.loadFailed') },
  );
  const entity = query.data?.strategicLeadNetwork;
  if (!entity) {
    return <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />;
  }
  return <NetworkPanel key={entity.id} initial={entity} />;
}

/**
 * The portal's Strategic Network tab, on host, venue and community leads: the
 * partners connected to this lead. It shows what is stored; opening it starts
 * no research. Its own error boundary keeps it from taking the lead page down.
 */
export function StrategicNetworkTab({ kind, id }: Readonly<LeadTabProps>) {
  const { t } = useTranslation();
  const type = STRATEGIC_TYPE_OF[kind];
  if (!type) return null;
  return (
    <DetailCard
      title={t('strategic.networkTab')}
      subtitle={t('strategic.lead.intro')}
      icon="hub"
      testID="lead-strategic-network-tab"
    >
      <ErrorBoundary route="LeadStrategicNetworkTab">
        <LeadNetwork type={type} id={id} />
      </ErrorBoundary>
    </DetailCard>
  );
}
