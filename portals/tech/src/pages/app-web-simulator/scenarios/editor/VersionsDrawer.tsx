import { useMutation, useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemText } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import { useConfirm } from '@duncit/dialogs';
import { DuncitButton } from '@duncit/buttons';
import { DetailsDrawer, EmptyState, QueryGuard } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { RESTORE_SCENARIO, SCENARIO_VERSIONS, type VersionRow } from '../queries';

interface Props {
  id: string;
  /** False for somebody else's scenario. */
  canRestore: boolean;
  onClose: () => void;
  onRestored: () => void;
}

/** Earlier versions of a scenario. Restoring one adds a new version; nothing is lost. */
export default function VersionsDrawer({ id, canRestore, onClose, onRestored }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, run } = useSimulatorAction('SimulatorScenarioVersions');
  const { data, loading, error } = useQuery(SCENARIO_VERSIONS, { variables: { id }, fetchPolicy: 'network-only' });
  const [restore] = useMutation(RESTORE_SCENARIO);
  const versions = data?.simulatorScenarioVersions ?? [];

  const putBack = async ({ version }: VersionRow) => {
    const agreed = await confirm({
      title: t('simulatorStudio.versions.restoreTitle', { vars: { version } }),
      message: t('simulatorStudio.versions.restoreMessage'),
      confirmLabel: t('simulatorStudio.versions.restore'),
    });
    if (!agreed) return;
    const result = await run('restore', () => restore({ variables: { id, version } }), t('simulatorStudio.versions.restored'));
    if (result) onRestored();
  };

  return (
    <DetailsDrawer open title={t('simulatorStudio.versions.title')} closeLabel={t('shell.common.close')} onClose={onClose}>
      <QueryGuard loading={loading && !data} error={error}>
        {versions.length === 0 && <EmptyState compact title={t('simulatorStudio.versions.empty')} />}
        <List dense>
          {versions.map((entry) => (
            <ListItem
              key={entry.version}
              disableGutters
              divider
              secondaryAction={
                canRestore && (
                  <DuncitButton size="small" startIcon={<RestoreIcon />} disabled={busy} onClick={() => putBack(entry)}>
                    {t('simulatorStudio.versions.restore')}
                  </DuncitButton>
                )
              }
            >
              <ListItemText
                primary={t('simulatorStudio.versions.line', { vars: { version: entry.version, steps: entry.steps } })}
                secondary={t('simulatorStudio.versions.by', { vars: { name: entry.saved_by_name, time: formatDateTime(entry.created_at) } })}
              />
            </ListItem>
          ))}
        </List>
      </QueryGuard>
    </DetailsDrawer>
  );
}
