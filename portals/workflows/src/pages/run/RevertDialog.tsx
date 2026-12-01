import { useQuery } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemText, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { REVERT_PLAN, REVERT_RUN } from '../../graphql/operations';
import type { UndoStep } from '../../lib/types';
import { useAction } from '../../lib/useAction';

/** Every change a run made and whether it can be taken back, before anything is. */
export default function RevertDialog({ runId, onClose }: Readonly<{ runId: string; onClose: () => void }>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const { data, loading, error } = useQuery<{ workflowRunRevertPlan: UndoStep[] }>(REVERT_PLAN, { variables: { run_id: runId }, fetchPolicy: 'network-only' });
  const steps = data?.workflowRunRevertPlan ?? [];
  const possible = steps.filter((step) => step.possible).length;
  const start = async () => {
    if (await act(REVERT_RUN, { id: runId }, { done: t('workflows.revert.done') })) onClose();
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="workflow-revert-title">
      <DialogTitle id="workflow-revert-title">{t('workflows.revert.title')}</DialogTitle>
      <DialogContent>
        <QueryGuard loading={loading} error={error}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(steps.length ? 'workflows.revert.intro' : 'workflows.revert.none')}
          </Typography>
          <List dense>
            {steps.map((step) => (
              <ListItem key={step.step_id} disableGutters>
                <ListItemText
                  primary={step.title}
                  secondary={step.possible ? t('workflows.revert.possible', { vars: { tool: step.undo_tool } }) : step.message}
                  slotProps={{ secondary: { sx: { color: step.possible ? 'success.main' : 'text.secondary', wordBreak: 'break-word' } } }}
                />
              </ListItem>
            ))}
          </List>
        </QueryGuard>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('workflows.common.cancel')}</DuncitButton>
        <DuncitButton variant="contained" color="warning" onClick={start} disabled={busy || possible === 0}>
          {t('workflows.revert.start', { vars: { count: possible } })}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
