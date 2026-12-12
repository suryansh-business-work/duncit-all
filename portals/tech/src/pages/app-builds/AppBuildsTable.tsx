import { useMemo, type MutableRefObject } from 'react';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, type TableFetch } from '@duncit/table';
import { appEntry } from '../mobile-apps/apps';
import { getRowId } from './cells';
import { makeAppBuildColumns } from './appBuildColumns';
import StorePresenceBar from './store-presence/StorePresenceBar';
import { storeRowStyle, storeStateOf } from './store-presence/storeState';
import { useStorePresence } from './store-presence/useStorePresence';
import { withStoreState } from './store-presence/versionCell';
import type { AppBuildApp, AppBuildPlatform, AppBuildRow, PushToAppStore, PushToPlay } from './queries';

interface Props {
  platform: AppBuildPlatform;
  app?: AppBuildApp;
  fetchRows: TableFetch<AppBuildRow>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onRowClick: (row: AppBuildRow) => void;
  onDelete: (row: AppBuildRow) => void;
  onPush: PushToPlay;
  onPushAppStore: PushToAppStore;
  /** The page heading — names the grid for screen readers and its bulk deletes in the header. */
  ariaLabel: string;
}

/**
 * Each table's id, which keeps its saved column choices: the member app's predate the split, every
 * other application's is its own name (Duncit CRM's Android one predates its iOS table).
 */
const appBuildsTableId = (app: AppBuildApp, platform: AppBuildPlatform): string => {
  if (app === 'DUNCIT') return platform === 'ANDROID' ? 'tech-app-builds-android' : 'tech-app-builds-ios';
  const suffix = platform === 'IOS' ? '-ios' : '';
  return `tech-app-builds-${app.toLowerCase()}${suffix}`;
};

export default function AppBuildsTable({
  platform,
  app = 'DUNCIT',
  fetchRows,
  refetchRef,
  onRowClick,
  onDelete,
  onPush,
  onPushAppStore,
  ariaLabel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { presence, loading, refresh } = useStorePresence(app, platform);
  const tableId = appBuildsTableId(app, platform);
  const isPrivate = appEntry(app).audience === 'ORGANIZATION';
  const columns = useMemo(
    () =>
      withStoreState(makeAppBuildColumns(t, platform, onDelete, onPush, onPushAppStore, isPrivate), (row) => storeStateOf(row, presence), {
        LIVE: t('techMobile.storeStateLive'),
        TESTING: t('techMobile.storeStateTesting'),
      }),
    [t, onDelete, onPush, onPushAppStore, platform, isPrivate, presence]
  );
  // Live on the store is green, with testers yellow; read from the store itself, not from what we pushed.
  const getRowStyle = useMemo(() => storeRowStyle(theme, presence), [theme, presence]);

  return (
    <>
      <StorePresenceBar platform={platform} presence={presence} loading={loading} onRefresh={refresh} />
      <DuncitTable<AppBuildRow>
        tableId={tableId}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('tech.appBuilds.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('tech.appBuilds.searchPlaceholder')}
        refetchRef={refetchRef}
        onRowClick={onRowClick}
        getRowStyle={getRowStyle}
        ariaLabel={ariaLabel}
      />
    </>
  );
}
