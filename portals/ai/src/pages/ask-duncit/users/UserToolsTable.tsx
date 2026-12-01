import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Chip, MenuItem, Select, Stack } from '@mui/material';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { notifyError } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { ASK_DUNCIT_USER_TOOL_TABLE, SET_ASK_DUNCIT_USER_TOOL_ACCESS } from '../shared/accessQueries';
import type { ToolOverride, UserToolRow } from '../shared/accessTypes';
import { standingKey, STANDINGS } from '../shared/labels';
import ToolName from '../shared/ToolName';
import { useCanControl } from '../shared/useCanControl';

interface Props {
  userId: string;
  onChanged: () => void;
}

const RISKS = ['READ', 'WRITE', 'DESTRUCTIVE'] as const;
const OVERRIDES = ['DEFAULT', 'ALLOW', 'BLOCK'] as const;
const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

/** Every tool as it stands for one person: open or not, what decides it, and their own setting for it. */
export default function UserToolsTable({ userId, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const canControl = useCanControl();
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<UserToolRow>(client, ASK_DUNCIT_USER_TOOL_TABLE, 'askDuncitUserToolTable', { extraVariables: { userId } }, [userId]);
  const [setAccess] = useMutation(SET_ASK_DUNCIT_USER_TOOL_ACCESS);
  const overrideLabels = useMemo<Record<ToolOverride, string>>(
    () => ({ DEFAULT: t('ai.askDuncit.users.overrides.DEFAULT'), ALLOW: t('ai.askDuncit.users.overrides.ALLOW'), BLOCK: t('ai.askDuncit.users.overrides.BLOCK') }),
    [t]
  );

  const change = useCallback(
    (row: UserToolRow, access: ToolOverride) => {
      setAccess({ variables: { userId, tool: row.name, access } })
        .then(() => {
          refetchRef.current?.();
          onChanged();
        })
        .catch((error: unknown) => notifyError(parseApiError(error) || t('ai.askDuncit.saveFailed')));
    },
    [setAccess, userId, onChanged, t]
  );

  const columns = useMemo<DuncitColumn<UserToolRow>[]>(
    () => [
      {
        field: 'name',
        type: 'text',
        headerName: t('ai.askDuncit.users.tool'),
        flex: 1,
        minWidth: 260,
        filterable: false,
        valueGetter: (row) => row.title,
        cellRenderer: (row) => <ToolName tool={row} />,
      },
      { field: 'category', type: 'text', headerName: t('ai.askDuncit.tools.area'), width: 140, valueGetter: (row) => row.category_label },
      { field: 'risk', type: 'enum', options: options(RISKS), headerName: t('ai.askDuncit.tools.risk'), width: 120, valueGetter: (row) => row.risk },
      {
        field: 'standing',
        type: 'enum',
        options: STANDINGS.map((value) => ({ value, label: t(standingKey(value)) })),
        headerName: t('ai.askDuncit.users.standing'),
        width: 190,
        valueGetter: (row) => t(standingKey(row.standing)),
        cellRenderer: (row) => (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            <Chip size="small" color={row.standing === 'ALLOWED' ? 'success' : 'default'} label={t(standingKey(row.standing))} />
            {row.standing === 'ALLOWED' && row.approval_required && <Chip size="small" variant="outlined" label={t('ai.askDuncit.tools.approval')} />}
          </Stack>
        ),
      },
      {
        field: 'override',
        type: 'enum',
        options: OVERRIDES.map((value) => ({ value, label: overrideLabels[value] })),
        headerName: t('ai.askDuncit.users.override'),
        width: 150,
        sortable: false,
        valueGetter: (row) => overrideLabels[row.override],
        cellRenderer: (row) => (
          <Select<ToolOverride>
            size="small"
            variant="standard"
            value={row.override}
            disabled={!canControl}
            onChange={(e) => change(row, e.target.value)}
            inputProps={{ 'aria-label': `${t('ai.askDuncit.users.override')}: ${row.title}` }}
          >
            {OVERRIDES.map((value) => (
              <MenuItem key={value} value={value}>
                {overrideLabels[value]}
              </MenuItem>
            ))}
          </Select>
        ),
      },
    ],
    [t, canControl, change, overrideLabels]
  );
  const getRowId = useCallback((row: UserToolRow) => row.name, []);

  return (
    <DuncitTable tableId="ai.askDuncit.userTools" columns={columns} fetchRows={fetchRows} getRowId={getRowId} refetchRef={refetchRef} defaultSort={{ field: 'standing', dir: 'asc' }} emptyText={t('ai.askDuncit.noData')} />
  );
}
