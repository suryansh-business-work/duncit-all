import { useMemo } from 'react';
import { Chip } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import type { StudioAppEntry } from './queries';

/** One table row: the app, and whether each store has a live version (the boolean a filter can ask about). */
export interface StudioAppRow {
  id: string;
  name: string;
  studio: string;
  play_store_url: string | null;
  app_store_url: string | null;
  on_play: boolean;
  on_app_store: boolean;
}

/** Who each studio serves, by the server's `studio` id. A studio this build does not know yet shows its id. */
const STUDIO_LABEL_KEYS: Readonly<Record<string, string>> = {
  venue: 'admin.studioApps.studios.venue',
  host: 'admin.studioApps.studios.host',
  club: 'admin.studioApps.studios.club',
  brand: 'admin.studioApps.studios.brand',
  gig: 'admin.studioApps.studios.gig',
};

export const toStudioAppRow = (entry: StudioAppEntry): StudioAppRow => ({
  id: entry.app,
  name: entry.name,
  studio: entry.studio,
  play_store_url: entry.play_store_url ?? null,
  app_store_url: entry.app_store_url ?? null,
  on_play: Boolean(entry.play_store_url),
  on_app_store: Boolean(entry.app_store_url),
});

const getRowId = (row: StudioAppRow) => row.id;
const searchOf = (row: StudioAppRow) => `${row.name} ${row.studio}`;

interface StoreCellProps {
  url: string | null;
  store: string;
  name: string;
}

/** A live store opens its page in a new tab; a store with nothing live says so instead of linking nowhere. */
function StoreCell({ url, store, name }: Readonly<StoreCellProps>) {
  const { t } = useTranslation();
  if (!url) {
    return <Chip size="small" variant="outlined" label={t('admin.studioApps.notLive')} data-testid="studio-app-not-live" />;
  }
  return (
    <Chip
      size="small"
      color="success"
      clickable
      component="a"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      icon={<OpenInNewIcon fontSize="small" />}
      label={t('admin.studioApps.live')}
      aria-label={t('admin.studioApps.openOn', { vars: { name, store } })}
      data-testid="studio-app-store-link"
    />
  );
}

/** Admin > Studio apps — one row per app, with its Google Play and App Store state. */
export default function StudioAppsTable({ rows }: Readonly<{ rows: readonly StudioAppRow[] }>) {
  const { t } = useTranslation();

  const columns = useMemo<DuncitColumn<StudioAppRow>[]>(() => {
    const studioLabel = (studio: string) => (STUDIO_LABEL_KEYS[studio] ? t(STUDIO_LABEL_KEYS[studio]) : studio);
    const googlePlay = t('admin.studioApps.googlePlay');
    const appStore = t('admin.studioApps.appStore');
    const liveText = (live: boolean) => (live ? t('admin.studioApps.live') : t('admin.studioApps.notLive'));
    return [
      { field: 'name', headerName: t('admin.studioApps.name'), type: 'text', flex: 1, minWidth: 200 },
      {
        field: 'studio',
        headerName: t('admin.studioApps.studio'),
        type: 'enum',
        options: Object.keys(STUDIO_LABEL_KEYS).map((value) => ({ value, label: studioLabel(value) })),
        width: 160,
        valueGetter: (row) => studioLabel(row.studio),
      },
      {
        field: 'on_play',
        headerName: googlePlay,
        type: 'boolean',
        width: 170,
        valueGetter: (row) => liveText(row.on_play),
        cellRenderer: (row) => <StoreCell url={row.play_store_url} store={googlePlay} name={row.name} />,
      },
      {
        field: 'on_app_store',
        headerName: appStore,
        type: 'boolean',
        width: 170,
        valueGetter: (row) => liveText(row.on_app_store),
        cellRenderer: (row) => <StoreCell url={row.app_store_url} store={appStore} name={row.name} />,
      },
    ];
  }, [t]);

  // The list is five rows the server answers in full: search, filters and sort run in memory.
  const fetchRows = useMemo(() => clientTableFetch<StudioAppRow>(rows, searchOf, columns), [rows, columns]);

  return (
    <DuncitTable<StudioAppRow>
      ariaLabel={t('admin.studioApps.title')}
      tableId="admin-studio-apps"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('admin.studioApps.empty')}
      searchPlaceholder={t('admin.studioApps.search')}
    />
  );
}
