import { useMemo } from 'react';
import { Stack, Typography } from '@mui/material';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { DetailsDrawer } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { NEARBY_AREA_USERS } from '../nearby/nearbyQueries';
import type { NearbyAreaUser } from '../types';
import { areaUserColumns } from './areaUserColumns';

const rowId = (row: NearbyAreaUser) => row.id;

interface Props {
  anchorId: string;
  onClose: () => void;
}

/** Everybody the zone's user count is made of, and why each one is in it. */
export default function AreaUsersDrawer({ anchorId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<NearbyAreaUser>(client, NEARBY_AREA_USERS, 'strategicNearbyAreaUsersTable', { extraVariables: { anchor_id: anchorId } }, [anchorId]);
  const columns = useMemo(() => areaUserColumns(t), [t]);
  return (
    <DetailsDrawer open title={t('strategic.nearby.areaUsers.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <Stack spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('strategic.nearby.areaUsers.hint')}
        </Typography>
        <DuncitTable<NearbyAreaUser>
          tableId="strategic.area-users"
          ariaLabel={t('strategic.nearby.areaUsers.title')}
          columns={columns}
          fetchRows={fetchRows}
          getRowId={rowId}
          emptyText={t('strategic.nearby.areaUsers.empty')}
          searchPlaceholder={t('strategic.nearby.areaUsers.search')}
          defaultSort={{ field: 'bookings', dir: 'desc' }}
        />
      </Stack>
    </DetailsDrawer>
  );
}
