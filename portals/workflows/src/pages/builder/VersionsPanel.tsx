import { useQuery } from '@apollo/client/react';
import { Chip, List, ListItem, ListItemText, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { RESTORE_VERSION, VERSIONS } from '../../graphql/operations';
import type { Version, Workflow } from '../../lib/types';
import { useAction } from '../../lib/useAction';

/** Every drawing this workflow had, and a way back to each. */
export default function VersionsPanel({ workflow, onWorkflow }: Readonly<{ workflow: Workflow; onWorkflow: (workflow: Workflow) => void }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const confirm = useConfirm();
  const { act, busy } = useAction();
  const { data, loading, error, refetch } = useQuery<{ workflowVersions: Version[] }>(VERSIONS, { variables: { workflow_id: workflow.id }, fetchPolicy: 'cache-and-network' });
  const rows = data?.workflowVersions ?? [];
  const restore = async (version: number) => {
    const sure = await confirm({ title: t('workflows.versions.restoreTitle', { vars: { version } }), message: t('workflows.versions.restoreMessage'), confirmLabel: t('workflows.versions.restore') });
    if (!sure) return;
    const saved = await act<{ restoreWorkflowVersion: Workflow }>(RESTORE_VERSION, { workflow_id: workflow.id, version }, { done: t('workflows.versions.restored', { vars: { version } }) });
    if (!saved) return;
    onWorkflow(saved.restoreWorkflowVersion);
    await refetch();
  };
  return (
    <QueryGuard loading={loading && !data} error={data ? undefined : error}>
      {rows.length ? null : <Typography variant="body2">{t('workflows.versions.empty')}</Typography>}
      <List dense disablePadding data-testid="workflow-versions">
        {rows.map((row) => (
          <ListItem
            key={row.id}
            disableGutters
            divider
            secondaryAction={
              row.version === workflow.version ? (
                <Chip size="small" color="success" variant="outlined" label={t('workflows.versions.current')} />
              ) : (
                <DuncitButton size="small" onClick={() => restore(row.version)} disabled={busy} aria-label={t('workflows.versions.restoreTitle', { vars: { version: row.version } })}>
                  {t('workflows.versions.restore')}
                </DuncitButton>
              )
            }
          >
            <ListItemText
              sx={{ pr: 10 }}
              primary={`${t('workflows.builder.version', { vars: { version: row.version } })}${row.note ? `: ${row.note}` : ''}`}
              secondary={[t('workflows.versions.steps', { vars: { count: row.node_count } }), row.created_by_name, formatDateTime(new Date(row.created_at))].filter(Boolean).join(', ')}
            />
          </ListItem>
        ))}
      </List>
    </QueryGuard>
  );
}
