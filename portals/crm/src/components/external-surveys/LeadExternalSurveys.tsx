import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';

import type { LeadVerificationEntity } from '../lead-verification-tab/LeadVerificationList';
import ExternalSurveysView from './ExternalSurveysView';
import { CRM_LEAD_EXTERNAL_SURVEYS, type CrmLeadExternalSurveysResult } from './queries';

/** A lead's verified external survey answers: any response whose confirmed email is one of the lead's contacts. */
export default function LeadExternalSurveys({ entity, leadId }: Readonly<{ entity: LeadVerificationEntity; leadId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<CrmLeadExternalSurveysResult>(CRM_LEAD_EXTERNAL_SURVEYS, {
    variables: { entity_type: entity, lead_id: leadId },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  return (
    <ExternalSurveysView
      responses={data?.crmLeadExternalSurveys}
      loading={loading}
      error={error}
      onRetry={() => {
        // A failed retry lands in `error` and the alert shows it again; the rejected promise adds nothing.
        refetch().catch(() => undefined);
      }}
      emptyText={t('externalSurveyRecords.leadEmpty')}
      testId="lead-external-surveys"
    />
  );
}
