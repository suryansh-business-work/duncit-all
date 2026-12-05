import { useMemo, type RefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { getMediaColumns } from './mediaColumns';
import type { StoreFilter } from './copy';
import { MEDIA_ASSETS_TABLE, ROOT_FOLDER, type MediaAsset, type MediaAssetKind } from './queries';

const getRowId = (row: MediaAsset) => row.id;

interface Props {
  /** The tab's kind; null lists every file. */
  kind: MediaAssetKind | null;
  /** The open library folder; null for the files at the top of the library. */
  folderId: string | null;
  store: StoreFilter;
  canEdit: boolean;
  onOpen: (asset: MediaAsset) => void;
  onAdd: () => void;
  refetchRef: RefObject<(() => void) | null>;
}

/** The open folder's files of the tab's kind, on the chosen store, newest first; a row opens its drawer. */
export default function MediaTable({ kind, folderId, store, canEdit, onOpen, onAdd, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  // A new fetch for a new tab: the table reads its first page again with the kind pinned.
  const fetchRows = useApolloTableFetch<MediaAsset>(
    client,
    MEDIA_ASSETS_TABLE,
    'mediaAssetsTable',
    {
      extraFilters: kind ? [{ field: 'kind', op: 'eq', value: kind }] : [],
      extraVariables: { folder_id: folderId ?? ROOT_FOLDER, storage: store === 'all' ? null : store },
    },
    [kind, folderId, store],
  );
  const columns = useMemo(() => getMediaColumns(t), [t]);

  return (
    <DuncitTable<MediaAsset>
      ariaLabel={t('marketing.mediaLibrary.tableLabel')}
      tableId="marketing-media-library"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      refetchRef={refetchRef}
      emptyText={t('marketing.mediaLibrary.empty')}
      searchPlaceholder={t('marketing.mediaLibrary.search')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      toolbarActions={
        canEdit ? (
          <DuncitButton variant="contained" startIcon={<AddPhotoAlternateIcon />} onClick={onAdd} data-tour="media-add" data-testid="media-add">
            {t('marketing.mediaLibrary.addFile')}
          </DuncitButton>
        ) : undefined
      }
    />
  );
}
