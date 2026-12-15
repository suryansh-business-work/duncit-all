import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { ChangeCycleForm } from './change-cycle';
import { payoutCycleColumns } from './columns';
import { metaCapturingClient } from './meta-client';
import PayoutSetupAlert from './PayoutSetupAlert';
import { USER_PAYOUT_CYCLES_TABLE, type PayoutCyclesMeta, type UserPayoutCycleRow } from './queries';

const getRowId = (row: UserPayoutCycleRow) => row.user_id;

/**
 * Finance › User Payout Cycles — everyone who can withdraw, the cycle their
 * withdrawal requests follow (their own pick or Duncit's default), their ₹1 bank
 * check and masked account. A row opens the change dialog; the server checks the
 * caller's role and city and logs the reason against the person.
 */
export default function UserPayoutCyclesPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [meta, setMeta] = useState<PayoutCyclesMeta>({ currency: '₹', setupMissing: [] });
  const [editing, setEditing] = useState<UserPayoutCycleRow | null>(null);
  const [version, setVersion] = useState(0);

  // The page's own facts (currency, what Razorpay still lacks) ride on the same table answer.
  const tableClient = useMemo(() => metaCapturingClient(client, setMeta), [client]);
  const fetchRows = useApolloTableFetch<UserPayoutCycleRow>(tableClient, USER_PAYOUT_CYCLES_TABLE, 'userPayoutCyclesTable', {}, [version]);
  const columns = useMemo(() => payoutCycleColumns(t, meta.currency), [t, meta.currency]);

  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3 }}>
        <EventRepeatIcon color="primary" sx={{ fontSize: 28 }} />
        <Box>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
            {t('finance.userPayoutCycles.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('finance.userPayoutCycles.subtitle')}
          </Typography>
        </Box>
      </Stack>
      <PayoutSetupAlert missing={meta.setupMissing} />
      <DuncitTable<UserPayoutCycleRow>
        ariaLabel={t('finance.userPayoutCycles.title')}
        tableId="finance-user-payout-cycles"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setEditing}
        emptyText={t('finance.userPayoutCycles.empty')}
        defaultSort={{ field: 'name', dir: 'asc' }}
        searchPlaceholder={t('finance.userPayoutCycles.search')}
      />
      <ChangeCycleForm
        row={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          setVersion((v) => v + 1);
        }}
      />
    </Box>
  );
}
