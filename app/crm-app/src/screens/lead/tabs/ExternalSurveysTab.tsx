import { YStack } from 'tamagui';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StateView } from '@/components/StateView';
import { CrmAppLeadExternalSurveysDocument } from '@/graphql/externalSurveys';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailCard } from './parts/DetailCard';
import { ExternalSurveyCard } from './parts/ExternalSurveyCard';
import type { LeadTabProps } from './parts/tabTypes';

function ExternalSurveysList({ kind, id }: Readonly<Pick<LeadTabProps, 'kind' | 'id'>>) {
  const { t } = useTranslation();
  const query = useGqlQuery(
    CrmAppLeadExternalSurveysDocument,
    { entity_type: kind, lead_id: id },
    { fallbackError: t('externalSurveyRecords.loadFailed') },
  );
  const responses = query.data?.crmLeadExternalSurveys;
  if (!responses) {
    return <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />;
  }
  if (responses.length === 0) {
    return (
      <StateView
        inline
        empty={t('externalSurveyRecords.leadEmpty')}
        emptyIcon="assignment-turned-in"
      />
    );
  }
  return (
    <YStack gap="$2" testID="lead-external-surveys">
      {responses.map((response, index) => (
        <ExternalSurveyCard key={response.id} response={response} defaultOpen={index === 0} />
      ))}
    </YStack>
  );
}

/**
 * The portal's External Surveys tab, on every lead kind: the answers given on
 * Duncit surveys with an email of this lead, confirmed with a code, newest
 * first. Its own error boundary keeps a bad answer from taking the lead page down.
 */
export function ExternalSurveysTab({ kind, id }: Readonly<LeadTabProps>) {
  const { t } = useTranslation();
  return (
    <DetailCard
      title={t('externalSurveyRecords.tabLabel')}
      subtitle={t('externalSurveyRecords.leadSubtitle')}
      icon="assignment-turned-in"
      testID="lead-external-surveys-tab"
    >
      <ErrorBoundary route="LeadExternalSurveysTab">
        <ExternalSurveysList kind={kind} id={id} />
      </ErrorBoundary>
    </DetailCard>
  );
}
