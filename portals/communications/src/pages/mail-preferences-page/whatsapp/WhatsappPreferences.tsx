import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { WaPreferenceDetails } from '../details';
import { WA_PREFERENCE_LOGS_TABLE, type WaPreferenceLogRow } from '../queries';
import { getWaPreferenceLogColumns } from './columns';

const getRowId = (row: WaPreferenceLogRow) => row.id;

/** The WhatsApp half: every switch a number flipped, from where, how and why. A row opens it in full. */
export default function WhatsappPreferences() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const fetchRows = useApolloTableFetch<WaPreferenceLogRow>(client, WA_PREFERENCE_LOGS_TABLE, 'whatsappPreferenceLogsTable');
  const columns = useMemo(() => getWaPreferenceLogColumns(t), [t]);

  return (
    <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('mailPreference.analytics.whatsappSubtitle')}
      </Typography>
      <DuncitTable<WaPreferenceLogRow>
        ariaLabel={t('mailPreference.analytics.whatsappLogTitle')}
        tableId="communications-whatsapp-preference-logs"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => setOpenId(row.id)}
        emptyText={t('mailPreference.analytics.whatsappLogEmpty')}
        searchPlaceholder={t('mailPreference.analytics.whatsappLogSearch')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
      <WaPreferenceDetails id={openId} onClose={() => setOpenId(null)} />
    </Stack>
  );
}
