import { useMemo } from 'react';
import { useTranslation } from '@duncit/shell';
import { clientTableFetch, DuncitTable } from '@duncit/table';
import { makeReleaseColumns } from './releaseColumns';
import type { AppBuildApp } from '../queries';
import { humanState, type ReleaseStore, type StoreReleaseRow } from './queries';

interface Props {
  store: ReleaseStore;
  app: AppBuildApp;
  rows: StoreReleaseRow[];
  /** Left out where a row has nothing to open. */
  onRowClick?: (row: StoreReleaseRow) => void;
  /** The tab heading — names the grid for screen readers. */
  ariaLabel: string;
}

const getRowId = (row: StoreReleaseRow) => row.id;

/** What the search box matches on: version, build, the store's word and whatever the issue says. */
const searchOf = (row: StoreReleaseRow) =>
  [
    row.version,
    row.build_number,
    humanState(row.state),
    row.review_state,
    row.track,
    row.build_no,
    row.issue?.reviewer_message ?? '',
    row.issue?.advice?.summary ?? '',
  ].join(' ');

/** One store's releases, already in hand — searched, filtered, sorted and paged in the browser. */
export default function ReleasesTable({ store, app, rows, onRowClick, ariaLabel }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo(() => makeReleaseColumns(t, store), [t, store]);
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  const base = store === 'APP_STORE' ? 'tech-store-releases-apple' : 'tech-store-releases-play';
  // The member app's ids predate the split and keep saved column choices.
  const tableId = app === 'DUNCIT' ? base : `${base}-${app.toLowerCase()}`;

  return (
    <DuncitTable<StoreReleaseRow>
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('tech.appBuilds.releasesEmpty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('tech.appBuilds.releasesSearchPlaceholder')}
      onRowClick={onRowClick}
      ariaLabel={ariaLabel}
    />
  );
}
