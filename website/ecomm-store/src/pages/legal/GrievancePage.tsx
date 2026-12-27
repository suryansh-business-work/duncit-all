import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';

import { useStoreSession } from '../../app/providers/SessionProvider';
import { STORE_LEGAL_INFO } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { usePageSeo } from '../../lib/usePageSeo';
import { ComplaintForm } from './complaint-form';
import { HelplineNote } from './HelplineNote';
import { LegalSection } from './LegalSection';
import { MyComplaints } from './MyComplaints';
import { OfficerSection } from './OfficerSection';
import { TrackComplaintForm } from './track-complaint-form';

/** /grievance: complain about the pet store, follow a complaint, and see who answers it. */
export function GrievancePage() {
  const { t } = useStoreT();
  const { signedIn } = useStoreSession();
  const { data, error } = useQuery(STORE_LEGAL_INFO);
  usePageSeo(t('ecommStore.complaint.title'));
  return (
    <Stack spacing={2} sx={{ maxWidth: 820, mx: 'auto' }}>
      <Typography variant="h1">{t('ecommStore.complaint.title')}</Typography>
      <Typography color="text.secondary">{t('ecommStore.complaint.intro')}</Typography>
      <LegalSection title={t('ecommStore.complaint.raiseTitle')} body={t('ecommStore.complaint.raiseBody')} testId="raise-complaint">
        <ComplaintForm />
      </LegalSection>
      {signedIn ? <MyComplaints /> : null}
      <LegalSection title={t('ecommStore.complaint.trackTitle')} body={t('ecommStore.complaint.trackBody')} testId="track-complaint">
        <TrackComplaintForm />
      </LegalSection>
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {data ? <OfficerSection officer={data.storeLegalInfo.officer} /> : null}
      <HelplineNote />
    </Stack>
  );
}
