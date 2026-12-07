import type { useTranslation } from '@duncit/shell';
import { PageErrorBoundary } from '@duncit/shell';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';

import type { LeadTab } from '../LeadTabs';
import { LeadDetailCard } from '../LeadDetailCard';
import type { LeadVerificationEntity } from '../lead-verification-tab/LeadVerificationList';
import LeadExternalSurveys from './LeadExternalSurveys';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The "External Surveys" tab every lead detail page shows, right after Verification — the CRM app shows the same tab. */
export function leadExternalSurveysTab(entity: LeadVerificationEntity, leadId: string, t: Translate): LeadTab {
  return {
    value: 'external-surveys',
    label: t('externalSurveyRecords.tabLabel'),
    icon: <AssignmentTurnedInIcon fontSize="small" />,
    render: () => (
      <PageErrorBoundary>
        <LeadDetailCard
          title={t('externalSurveyRecords.tabLabel')}
          subtitle={t('externalSurveyRecords.leadSubtitle')}
          icon={<AssignmentTurnedInIcon color="primary" />}
        >
          <LeadExternalSurveys entity={entity} leadId={leadId} />
        </LeadDetailCard>
      </PageErrorBoundary>
    ),
  };
}
