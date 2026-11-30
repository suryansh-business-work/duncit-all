import { useQuery } from '@apollo/client/react';
import { Alert, Grid, Stack } from '@mui/material';
import ContactsIcon from '@mui/icons-material/Contacts';
import GroupIcon from '@mui/icons-material/Group';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import AudienceKindCard from './AudienceKindCard';
import { AUDIENCE_KIND_COUNT } from './queries';
import { AUDIENCE_PATHS, canUseCrmAudience } from './paths';

interface CountData {
  audienceListsTable: { total: number };
}

/** Campaigns > Audiences: the two ways to build one. */
export default function AudiencesPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const crm = canUseCrmAudience(user?.roles);
  const inApp = useQuery<CountData>(AUDIENCE_KIND_COUNT, { variables: { kind: 'IN_APP' }, fetchPolicy: 'cache-and-network' });
  const leads = useQuery<CountData>(AUDIENCE_KIND_COUNT, { variables: { kind: 'CRM' }, skip: !crm, fetchPolicy: 'cache-and-network' });
  const error = inApp.error ?? leads.error;

  return (
    <Stack spacing={3}>
      <PageHeader title={t('marketing.audiences.title')} subtitle={t('marketing.audiences.subtitle')} />
      {error && <Alert severity="error">{parseApiError(error, t('marketing.audiences.loadFailed'))}</Alert>}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <AudienceKindCard
            icon={<GroupIcon />}
            title={t('marketing.audiences.inAppTitle')}
            text={t('marketing.audiences.inAppText')}
            count={inApp.data?.audienceListsTable.total ?? null}
            listsTo={AUDIENCE_PATHS.inApp}
            createTo={AUDIENCE_PATHS.inAppNew}
            testId="audience-card-in-app"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          {crm ? (
            <AudienceKindCard
              icon={<ContactsIcon />}
              title={t('marketing.audiences.crmTitle')}
              text={t('marketing.audiences.crmText')}
              count={leads.data?.audienceListsTable.total ?? null}
              listsTo={AUDIENCE_PATHS.crm}
              createTo={AUDIENCE_PATHS.crmNew}
              testId="audience-card-crm"
            />
          ) : (
            <Alert severity="info">{t('marketing.audiences.crmRefused')}</Alert>
          )}
        </Grid>
      </Grid>
    </Stack>
  );
}
