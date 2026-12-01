import { useQuery } from '@apollo/client/react';
import Grid from '@mui/material/Grid';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ASK_DUNCIT_TOOL_SUMMARY } from '../shared/accessQueries';
import type { RoleKey } from '../shared/types';

interface Summary {
  total: number;
  allowed: number;
  reads: number;
  changes: number;
  needs_approval: number;
  blocked: number;
}

/** How much one role's assistant can reach, at a glance. */
export default function ToolSummary({ role }: Readonly<{ role: RoleKey }>) {
  const { t } = useTranslation();
  const { data, loading } = useQuery<{ askDuncitToolSummary: Summary }>(ASK_DUNCIT_TOOL_SUMMARY, { variables: { role }, fetchPolicy: 'cache-and-network' });
  const s = data?.askDuncitToolSummary;
  const cards = [
    { key: 'allowed', label: t('ai.askDuncit.tools.sumAllowed'), value: s?.allowed, sub: s && t('ai.askDuncit.tools.sumOf', { vars: { total: s.total } }) },
    { key: 'reads', label: t('ai.askDuncit.tools.sumReads'), value: s?.reads },
    { key: 'changes', label: t('ai.askDuncit.tools.sumChanges'), value: s?.changes },
    { key: 'approval', label: t('ai.askDuncit.tools.sumApproval'), value: s?.needs_approval },
    { key: 'blocked', label: t('ai.askDuncit.tools.sumBlocked'), value: s?.blocked },
  ];
  return (
    <Grid container spacing={2} sx={{ mb: 3 }}>
      {cards.map((card) => (
        <Grid key={card.key} size={{ xs: 6, sm: 4, lg: 2.4 }}>
          <StatCard label={card.label} labelVariant="caption" value={card.value ?? 0} sub={card.sub} valueVariant="h6" loading={loading && !s} />
        </Grid>
      ))}
    </Grid>
  );
}
