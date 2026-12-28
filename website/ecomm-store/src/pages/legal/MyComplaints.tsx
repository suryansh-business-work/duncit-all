import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';

import { MY_COMPLAINTS } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { ComplaintCard } from './ComplaintCard';
import { LegalSection } from './LegalSection';

/** A signed-in shopper's own complaints, newest first. */
export function MyComplaints() {
  const { t } = useStoreT();
  const { data, error } = useQuery(MY_COMPLAINTS, { fetchPolicy: 'cache-and-network' });
  const complaints = data?.storeMyGrievances;
  return (
    <LegalSection title={t('ecommStore.complaint.mineTitle')} testId="my-complaints">
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {complaints?.length === 0 ? <Typography color="text.secondary">{t('ecommStore.complaint.mineEmpty')}</Typography> : null}
      <Stack spacing={1.5}>
        {complaints?.map((complaint) => <ComplaintCard key={complaint.grievance_no} complaint={complaint} />)}
      </Stack>
    </LegalSection>
  );
}
