import { useRef, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialBoost, SocialBoostSetup } from '@duncit/gql-types';
import { formatCurrency, parseApiError } from '@duncit/utils';
import BoostDetailDialog from './BoostDetailDialog';
import NewBoostDialog from './NewBoostDialog';
import { getBoostColumns } from './columns';
import { SOCIAL_BOOSTS_TABLE, SOCIAL_BOOST_SETUP } from './queries';

const getRowId = (row: SocialBoost) => row.id;

/** Instagram posts paid to reach more people: make one, watch it, stop it. */
export default function BoostsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat();
  const refetchRef = useRef<(() => void) | null>(null);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const setupQuery = useQuery<{ socialBoostSetup: SocialBoostSetup }>(SOCIAL_BOOST_SETUP, { fetchPolicy: 'cache-and-network' });
  const fetchRows = useApolloTableFetch<SocialBoost>(client, SOCIAL_BOOSTS_TABLE, 'socialBoostsTable');
  const setup = setupQuery.data?.socialBoostSetup;
  const ready = Boolean(setup?.configured && setup.has_account && !setup.error);

  const changed = () => {
    refetchRef.current?.();
    setupQuery.refetch().catch(() => undefined);
  };

  return (
    <Box sx={{ p: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', mb: 2 }}>
        <Box>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
            {t('shell.nav.boostedPosts')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.boosts.subtitle')}
          </Typography>
        </Box>
        <DuncitButton variant="contained" startIcon={<RocketLaunchIcon />} disabled={!ready} onClick={() => setCreating(true)}>
          {t('marketing.boosts.boost')}
        </DuncitButton>
      </Stack>

      <Stack spacing={1} sx={{ mb: 2 }}>
        {setupQuery.error && <Alert severity="error">{parseApiError(setupQuery.error)}</Alert>}
        {setup && !setup.has_account && <Alert severity="info">{t('marketing.boosts.noAccount')}</Alert>}
        {setup && !setup.configured && <Alert severity="info">{t('marketing.boosts.notSetUp')}</Alert>}
        {setup?.error && <Alert severity="warning">{t('marketing.boosts.metaSaid', { vars: { reason: setup.error } })}</Alert>}
        {ready && setup && (
          <Typography variant="body2">
            {t('marketing.boosts.limit', {
              vars: { committed: formatCurrency(setup.committed, setup.currency), cap: formatCurrency(setup.daily_cap, setup.currency) },
            })}
          </Typography>
        )}
      </Stack>

      <DuncitTable<SocialBoost>
        ariaLabel={t('shell.nav.boostedPosts')}
        tableId="marketing-boosts"
        columns={getBoostColumns(formatDateTime, t)}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => setOpenId(row.id)}
        refetchRef={refetchRef}
        emptyText={t('marketing.boosts.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('marketing.boosts.search')}
      />

      {creating && setup && (
        <NewBoostDialog
          setup={setup}
          onClose={() => setCreating(false)}
          onFailed={changed}
          onCreated={(id) => {
            setCreating(false);
            setOpenId(id);
            changed();
          }}
        />
      )}
      {openId && <BoostDetailDialog id={openId} onClose={() => setOpenId(null)} onChanged={changed} />}
    </Box>
  );
}
