import { useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemText } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DetailsDrawer, EmptyState, QueryGuard } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { labelOf } from '../../../shared/labels';
import { VERSION_NOTE_KEY } from '../../labels';
import { VERSIONS } from '../../queries';

interface Props {
  id: string;
  busy: boolean;
  onRestore: (revision: number) => Promise<boolean>;
  onClose: () => void;
}

/** Earlier timelines of this video. Putting one back is itself a new version. */
export default function VersionsDrawer({ id, busy, onRestore, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(VERSIONS, { variables: { id }, fetchPolicy: 'network-only' });
  const versions = data?.simulatorVideoVersions ?? [];
  const restore = async (revision: number) => {
    if (await onRestore(revision)) onClose();
  };
  return (
    <DetailsDrawer open title={t('simulatorEditor.versions.title')} subtitle={t('simulatorEditor.versions.subtitle')} closeLabel={t('shell.common.close')} onClose={onClose}>
      <QueryGuard loading={loading} error={error}>
        {versions.length === 0 && <EmptyState compact title={t('simulatorEditor.versions.empty')} />}
        <List disablePadding>
          {versions.map(({ revision, note, saved_by_name, created_at }, index) => (
            <ListItem
              key={revision}
              divider
              secondaryAction={
                <DuncitButton
                  size="small"
                  disabled={busy || index === 0}
                  onClick={() => restore(revision)}
                  aria-label={t('simulatorEditor.versions.restoreNumber', { vars: { number: revision } })}
                >
                  {t('simulatorEditor.versions.restore')}
                </DuncitButton>
              }
            >
              <ListItemText
                primary={note ? t('simulatorEditor.versions.versionNote', { vars: { number: revision, note: labelOf(VERSION_NOTE_KEY, note, t) } }) : t('simulatorEditor.versions.version', { vars: { number: revision } })}
                secondary={t('simulatorEditor.versions.saved', { vars: { name: saved_by_name, time: formatDateTime(created_at) } })}
              />
            </ListItem>
          ))}
        </List>
      </QueryGuard>
    </DetailsDrawer>
  );
}
