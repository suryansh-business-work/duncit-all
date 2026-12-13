import { useCallback, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { TAB_PARAM } from '@duncit/tabs';
import { APP_TUTORIALS_TABLE, type AppTutorialRow } from '../queries';
import AppVideoDialog from './AppVideoDialog';
import { useAppVideoActions } from './useAppVideoActions';
import { useAppVideoColumns } from './useAppVideoColumns';

const getRowId = (row: AppTutorialRow) => row.id;

/** Learning videos: the Learnings listed under this app on duncit.com/apps, written and published from here. */
export default function LearningVideosTab({ appId }: Readonly<{ appId: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [, setSearchParams] = useSearchParams();
  const refetchRef = useRef<(() => void) | null>(null);
  const [editing, setEditing] = useState<AppTutorialRow | 'new' | null>(null);
  const refresh = useCallback(() => refetchRef.current?.(), []);
  const actions = useAppVideoActions(refresh);
  const onCaptions = useCallback((row: AppTutorialRow) => setSearchParams({ [TAB_PARAM]: 'captions', video: row.id }), [setSearchParams]);
  const columns = useAppVideoColumns({ onEdit: setEditing, onDelete: actions.remove, onToggle: actions.toggle, onCaptions });
  const fetchRows = useApolloTableFetch<AppTutorialRow>(client, APP_TUTORIALS_TABLE, 'tutorialsTable', { extraFilters: [{ field: 'apps', op: 'eq', value: appId }] }, [appId]);

  return (
    <>
      <DuncitTable<AppTutorialRow>
        tableId="website-app-videos"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setEditing}
        toolbarActions={
          <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')} data-testid="app-video-new">
            {t('websiteApp.apps.videos.newVideo')}
          </DuncitButton>
        }
        emptyText={t('websiteApp.apps.videos.empty')}
        defaultSort={{ field: 'sort_order', dir: 'asc' }}
        searchPlaceholder={t('websiteApp.apps.videos.search')}
        refetchRef={refetchRef}
      />
      <AppVideoDialog appId={appId} editing={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </>
  );
}
