import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Box, Typography } from '@mui/material';
import { PageErrorBoundary, useTranslation } from '@duncit/shell';
// The same list the CRM lead page's External Surveys tab draws, as the Chats tab reuses the CRM console's section.
import ExternalSurveysView from '../../../../crm/src/components/external-surveys/ExternalSurveysView';
import { EXTERNAL_SURVEY_RECORD_FIELDS, type ExternalSurveyRecord } from '../../../../crm/src/components/external-surveys/queries';

/** A user's verified external survey answers: any response confirmed with the account's email, newest first. */
export const USER_EXTERNAL_SURVEYS = gql`
  query AdminUserExternalSurveys($user_id: ID!) {
    userExternalSurveyResponses(user_id: $user_id) {
      ...ExternalSurveyRecordFields
    }
  }
  ${EXTERNAL_SURVEY_RECORD_FIELDS}
`;

function UserExternalSurveysList({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ userExternalSurveyResponses: ExternalSurveyRecord[] }>(USER_EXTERNAL_SURVEYS, {
    variables: { user_id: userId },
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  return (
    <ExternalSurveysView
      responses={data?.userExternalSurveyResponses}
      loading={loading}
      error={error}
      onRetry={() => {
        // A failed retry lands in `error` and the alert shows it again; the rejected promise adds nothing.
        refetch().catch(() => undefined);
      }}
      emptyText={t('externalSurveyRecords.userEmpty')}
      testId="admin-user-external-surveys"
    />
  );
}

/** The Surveys tab's second part, under the onboarding survey answers. */
export default function UserExternalSurveysSection({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  return (
    <Box component="section" aria-labelledby="admin-user-external-surveys-title">
      <Typography id="admin-user-external-surveys-title" component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
        {t('externalSurveyRecords.title')}
      </Typography>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 1.5 }}>
        {t('externalSurveyRecords.userSubtitle')}
      </Typography>
      <PageErrorBoundary>
        <UserExternalSurveysList userId={userId} />
      </PageErrorBoundary>
    </Box>
  );
}
