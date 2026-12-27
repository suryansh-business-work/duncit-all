import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { EmptyState } from '../../components/EmptyState';
import { TicketList } from '../../components/support-tickets';
import { MY_TICKETS } from '../../graphql/support';
import { useStoreT } from '../../i18n';
import { paths } from '../../lib/paths';
import { AccountLayout } from './AccountLayout';

/** /account/support: every question the shopper has asked the store, and the answers. */
export function SupportPage() {
  const { t } = useStoreT();
  const { data, loading, error } = useQuery(MY_TICKETS, { fetchPolicy: 'cache-and-network' });
  const tickets = data?.storeMySupportTickets ?? [];
  const raise = (
    <DuncitButton component={RouterLink} to={paths.contact} variant="contained" sx={{ alignSelf: 'flex-start' }}>
      {t('ecommStore.contact.raiseTitle')}
    </DuncitButton>
  );
  let body = (
    <Stack spacing={2}>
      {raise}
      <TicketList tickets={tickets} />
    </Stack>
  );
  if (loading && tickets.length === 0) body = <Loader label={t('ecommStore.common.loading')} />;
  else if (error) body = <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert>;
  else if (tickets.length === 0) body = <EmptyState icon={<SupportAgentRoundedIcon />} title={t('ecommStore.support.none')} body={t('ecommStore.support.noneBody')} action={raise} />;
  return <AccountLayout title={t('ecommStore.account.support')}>{body}</AccountLayout>;
}
