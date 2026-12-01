import { useCallback, useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Box, Chip, Link, Stack, Typography } from '@mui/material';
import PersonAddAltIcon from '@mui/icons-material/PersonAddAlt';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import PageHeader from '../shared/PageHeader';
import { ASK_DUNCIT_USERS_TABLE } from '../shared/accessQueries';
import { ACCESS_LEVELS, type UserRow } from '../shared/accessTypes';
import { USER_STATE_COLOR, USER_STATE_KEY } from '../shared/labels';
import { ROLE_KEYS } from '../shared/types';
import { useCanControl } from '../shared/useCanControl';
import AddPersonDialog from './AddPersonDialog';
import UserDrawer from './UserDrawer';

const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/**
 * Ask Duncit › User Access — everyone who uses the assistant, and what each
 * person's may do on top of their role: level, tools, limits, features, extra
 * instructions, for as long as set. `?user=` opens one person.
 */
export default function AskDuncitUsersPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const canControl = useCanControl();
  const [params, setParams] = useSearchParams();
  const openId = params.get('user');
  const [adding, setAdding] = useState(false);
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<UserRow>(client, ASK_DUNCIT_USERS_TABLE, 'askDuncitUsersTable');

  const open = useCallback(
    (id: string | null) => {
      setParams(id ? { user: id } : {}, { replace: true });
    },
    [setParams]
  );

  const columns = useMemo<DuncitColumn<UserRow>[]>(
    () => [
      {
        field: 'user_name',
        type: 'text',
        headerName: t('ai.askDuncit.users.person'),
        flex: 1,
        minWidth: 220,
        filterable: false,
        valueGetter: (row) => row.user_name || row.user_id,
        cellRenderer: (row) => (
          <Stack>
            <Typography variant="body2" noWrap>
              {row.user_name || row.user_id}
            </Typography>
            {row.note && (
              <Typography variant="caption" noWrap title={row.note} sx={{ color: 'text.secondary' }}>
                {row.note}
              </Typography>
            )}
          </Stack>
        ),
      },
      {
        field: 'access',
        type: 'enum',
        options: options(ACCESS_LEVELS),
        headerName: t('ai.askDuncit.users.state'),
        width: 140,
        sortable: false,
        valueGetter: (row) => t(USER_STATE_KEY[row.state]),
        cellRenderer: (row) => <Chip size="small" color={USER_STATE_COLOR[row.state]} label={t(USER_STATE_KEY[row.state])} />,
      },
      { field: 'role_key', type: 'enum', options: options(ROLE_KEYS), headerName: t('ai.askDuncit.col.role'), width: 150, sortable: false, valueGetter: (row) => row.role_key || '—' },
      { field: 'messages', type: 'number', headerName: t('ai.askDuncit.users.messages'), width: 120, filterable: false, valueGetter: (row) => row.messages },
      { field: 'violations', type: 'number', headerName: t('ai.askDuncit.users.violations'), width: 140, filterable: false, valueGetter: (row) => row.violations },
      dateColumn<UserRow>({ field: 'last_used_at', headerName: t('ai.askDuncit.users.lastUsed'), width: 165 }),
    ],
    [t]
  );
  const getRowId = useCallback((row: UserRow) => row.id, []);

  return (
    <Box>
      <PageHeader
        title={t('ai.askDuncit.users.title')}
        subtitle={t('ai.askDuncit.users.subtitle')}
        actions={
          canControl ? (
            <DuncitButton variant="contained" startIcon={<PersonAddAltIcon />} onClick={() => setAdding(true)}>
              {t('ai.askDuncit.users.add')}
            </DuncitButton>
          ) : undefined
        }
      />
      <Alert severity="info" sx={{ mb: 2 }}>
        {t(canControl ? 'ai.askDuncit.users.limits' : 'ai.askDuncit.readOnlyControl')}{' '}
        <Link component={RouterLink} to="/ask-duncit/control-center">
          {t('ai.askDuncit.nav.controlCenter')}
        </Link>
      </Alert>
      <DuncitTable
        tableId="ai.askDuncit.users"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        onRowClick={(row) => open(row.user_id)}
        defaultSort={{ field: 'last_used_at', dir: 'desc' }}
        emptyText={t('ai.askDuncit.users.empty')}
      />
      {adding && (
        <AddPersonDialog
          onClose={() => setAdding(false)}
          onPick={(id) => {
            setAdding(false);
            open(id);
          }}
        />
      )}
      <UserDrawer userId={openId} onClose={() => open(null)} onChanged={() => refetchRef.current?.()} />
    </Box>
  );
}
