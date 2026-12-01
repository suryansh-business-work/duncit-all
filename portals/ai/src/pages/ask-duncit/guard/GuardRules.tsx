import { useCallback, useMemo } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import type { GuardRule } from '../shared/accessTypes';

const searchOf = (rule: GuardRule) => `${rule.label} ${rule.id}`;

/** Every rule a message is checked against, and what it does under the saved settings. */
export default function GuardRules({ rules }: Readonly<{ rules: GuardRule[] }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<GuardRule>[]>(() => {
    const effectOf = (rule: GuardRule) => {
      if (rule.locked) return t('ai.askDuncit.guard.alwaysOn');
      return t(rule.blocking ? 'ai.askDuncit.guard.blocks' : 'ai.askDuncit.guard.flags');
    };
    return [
      { field: 'label', type: 'text', headerName: t('ai.askDuncit.guard.rule'), flex: 1, minWidth: 300, sortable: false, filterable: false, valueGetter: (row) => row.label },
      { field: 'id', type: 'text', headerName: t('ai.askDuncit.guard.ruleId'), width: 220, sortable: false, filterable: false, valueGetter: (row) => row.id },
      {
        field: 'blocking',
        type: 'text',
        headerName: t('ai.askDuncit.col.status'),
        width: 150,
        sortable: false,
        filterable: false,
        valueGetter: effectOf,
        cellRenderer: (row) => <Chip size="small" color={row.blocking ? 'error' : 'default'} label={effectOf(row)} />,
      },
    ];
  }, [t]);
  const fetchRows = useMemo(() => clientTableFetch<GuardRule>(rules, searchOf, columns), [rules, columns]);
  const getRowId = useCallback((row: GuardRule) => row.id, []);
  return (
    <Box component="section">
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
        {t('ai.askDuncit.guard.rules')}
      </Typography>
      <DuncitTable key={rules.map((rule) => `${rule.id}:${rule.blocking}`).join(',')} tableId="ai.askDuncit.guardRules" columns={columns} fetchRows={fetchRows} getRowId={getRowId} emptyText={t('ai.askDuncit.noData')} />
    </Box>
  );
}
