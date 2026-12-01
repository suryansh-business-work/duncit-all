import { Box, Typography } from '@mui/material';
import { dateColumn, rowMenuColumn, type DuncitColumn } from '@duncit/table';
import type { useTranslation } from '@duncit/shell';
import { AI_STATE_KEYS } from '@duncit/utils';
import type { Allowance } from '../queries';
import StateChip from './StateChip';
import UsageBar from './UsageBar';
import { limitMenu } from './limit-menu';
import { tokensText } from './usage-text';
import type { LimitActions } from './useLimitActions';

type Translate = ReturnType<typeof useTranslation>['t'];

const STATES = ['OK', 'NEAR', 'REACHED', 'BLOCKED', 'UNLIMITED'] as const;

/** Two lines in one cell: a name, and what tells it apart from another of that name. */
export function NameCell({ name, detail }: Readonly<{ name: string; detail: string }>) {
  return (
    <Box>
      <Typography variant="body2" noWrap>
        {name}
      </Typography>
      <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
        {detail}
      </Typography>
    </Box>
  );
}

/** The person a row is about: their name over their email. */
export const personColumn = <Row,>(
  t: Translate,
  person: (row: Row) => { name: string; email: string },
  over: { field?: string; sortable?: boolean; filterable?: boolean } = {}
): DuncitColumn<Row> => ({
  field: 'name',
  headerName: t('ai.limits.people.person'),
  flex: 1,
  minWidth: 200,
  type: 'text',
  cellRenderer: (row) => <NameCell name={person(row).name || t('ai.limits.unknownPerson')} detail={person(row).email} />,
  valueGetter: (row) => person(row).name,
  ...over,
});

/** Everything an allowance's row shows after whose it is, and what can be done to it. */
export const allowanceColumns = (t: Translate, actions: LimitActions): DuncitColumn<Allowance>[] => [
  { field: 'used_usd', headerName: t('ai.limits.people.used'), width: 190, type: 'number', cellRenderer: (row) => <UsageBar row={row} />, valueGetter: (row) => row.used_usd },
  {
    field: 'state',
    headerName: t('ai.limits.people.state'),
    width: 140,
    type: 'enum',
    options: STATES.map((state) => ({ value: state, label: t(AI_STATE_KEYS[state]) })),
    cellRenderer: (row) => <StateChip state={row.state} />,
    valueGetter: (row) => row.state,
  },
  { field: 'used_tokens', headerName: t('ai.limits.people.tokens'), width: 150, type: 'number', valueGetter: (row) => tokensText(row, t) },
  { field: 'calls', headerName: t('ai.limits.people.calls'), width: 100, type: 'number', valueGetter: (row) => row.calls },
  { field: 'blocked_calls', headerName: t('ai.limits.people.refused'), width: 110, type: 'number', filterable: false, valueGetter: (row) => row.blocked_calls },
  dateColumn<Allowance>({ field: 'last_used_at', headerName: t('ai.limits.people.lastUsed'), width: 165, hide: false }),
  rowMenuColumn<Allowance>({
    ariaLabel: (row) => t('ai.limits.actionsFor', { vars: { name: row.name || row.key } }),
    items: (row) => limitMenu(row, actions, t),
  }),
];
