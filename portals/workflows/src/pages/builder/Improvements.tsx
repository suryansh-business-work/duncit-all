import { Paper, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { IMPROVE, SET_IMPROVEMENT } from '../../graphql/operations';
import { IMPACT_COLORS, IMPACT_KEYS } from '../../lib/labels';
import type { Improvement, ImprovementStatus } from '../../lib/types';
import { useAction } from '../../lib/useAction';

interface Props {
  workflowId: string;
  rows: readonly Improvement[];
  onChanged: () => Promise<unknown>;
}

const STATE_KEYS: Readonly<Record<string, string>> = { APPLIED: 'workflows.insights.applied', DISMISSED: 'workflows.insights.dismissed' };

/** What AI would change, from how the runs went. It changes nothing by itself. */
export default function Improvements({ workflowId, rows, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const ask = async () => {
    if (await act(IMPROVE, { workflow_id: workflowId })) await onChanged();
  };
  const set = async (id: string, status: ImprovementStatus) => {
    if (await act(SET_IMPROVEMENT, { id, status })) await onChanged();
  };
  return (
    <Stack spacing={1}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="overline">{t('workflows.insights.improvements')}</Typography>
        <DuncitButton size="small" startIcon={<AutoAwesomeIcon />} onClick={ask} disabled={busy}>
          {t(busy ? 'workflows.insights.asking' : 'workflows.insights.ask')}
        </DuncitButton>
      </Stack>
      {rows.length ? null : <Typography variant="body2">{t('workflows.insights.noImprovements')}</Typography>}
      {rows.map((row) => (
        <Paper key={row.id} variant="outlined" sx={{ p: 1.25 }} data-testid="workflow-improvement">
          <Stack spacing={0.75}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {row.title}
              </Typography>
              <StatusChip status={row.impact} colorMap={IMPACT_COLORS} variant="outlined" label={t(IMPACT_KEYS[row.impact] ?? 'workflows.insights.impactLow')} />
            </Stack>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {row.detail}
            </Typography>
            {row.status === 'NEW' ? (
              <Stack direction="row" spacing={1}>
                <DuncitButton size="small" onClick={() => set(row.id, 'APPLIED')} disabled={busy}>
                  {t('workflows.insights.apply')}
                </DuncitButton>
                <DuncitButton size="small" color="inherit" onClick={() => set(row.id, 'DISMISSED')} disabled={busy}>
                  {t('workflows.insights.dismiss')}
                </DuncitButton>
              </Stack>
            ) : (
              <Typography variant="caption">{t(STATE_KEYS[row.status])}</Typography>
            )}
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}
