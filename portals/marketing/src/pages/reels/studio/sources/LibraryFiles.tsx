import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, List, ListItem, ListItemText, Stack, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { Loader } from '@duncit/ui';
import { formatBytes, parseApiError } from '@duncit/utils';
import { familyOf } from '../../../media-library-page/copy';
import { MEDIA_ASSETS_TABLE, ROOT_FOLDER, type MediaAsset } from '../../../media-library-page/queries';
import type { ReelUploadInput } from '../../types';
import MediaThumb from '../MediaThumb';
import { ShelfSearchField } from './ShelfParts';

/** How many files one folder lists; a larger folder is searched. */
const PAGE_SIZE = 50;
const THUMB_KIND = { image: 'IMAGE', video: 'VIDEO', audio: 'AUDIO' } as const;
const TEXT_SLOTS = { primary: { noWrap: true, variant: 'body2' }, secondary: { noWrap: true, variant: 'caption' } } as const;

interface Props {
  /** The library folder; null for the files at the top of the library. */
  folderId: string | null;
  /** Addresses of the files this reel already holds. */
  heldUrls: ReadonlySet<string>;
  onAdd: (uploads: ReelUploadInput[]) => Promise<boolean>;
}

/** One library folder's files, newest first, each a button that adds it to the reel; a file already in the reel shows a tick. */
export default function LibraryFiles({ folderId, heldUrls, onAdd }: Readonly<Props>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const query = useMemo(() => ({ search: search.trim() || null, page: 1, page_size: PAGE_SIZE, sort_by: 'created_at', sort_dir: 'desc' }), [search]);
  const { data, loading, error } = useQuery<{ mediaAssetsTable: { rows: MediaAsset[]; total: number } }>(MEDIA_ASSETS_TABLE, {
    variables: { query, folder_id: folderId ?? ROOT_FOLDER },
    fetchPolicy: 'cache-and-network',
  });
  const rows = data?.mediaAssetsTable.rows ?? [];
  const total = data?.mediaAssetsTable.total ?? 0;

  const add = (asset: MediaAsset) => onAdd([{ url: asset.url, name: asset.name, width: asset.width, height: asset.height, size_bytes: asset.size_bytes }]);

  return (
    <Stack sx={{ minHeight: 0, flex: 1 }} data-testid="reel-library-files">
      <Stack sx={{ px: 1.5, pb: 1 }}>
        <ShelfSearchField value={search} onChange={setSearch} label={t('ai.reels.library.search')} placeholder={t('ai.reels.library.searchPlaceholder')} testId="reel-library-search" />
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {error && (
          <Alert severity="error" sx={{ m: 1.5 }} data-testid="reel-library-error">
            {parseApiError(error, t('ai.reels.library.failed'))}
          </Alert>
        )}
        {loading && !data && <Loader variant="block" />}
        {data && rows.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary', px: 2, py: 1 }} data-testid="reel-library-empty">
            {t('ai.reels.library.empty')}
          </Typography>
        )}
        {rows.length > 0 && (
          <List dense disablePadding aria-label={t('ai.reels.library.filesLabel')}>
            {rows.map((asset) => {
              const held = heldUrls.has(asset.url);
              const action = held ? (
                <Tooltip title={t('ai.reels.sources.alreadyAdded')}>
                  <CheckIcon fontSize="small" titleAccess={t('ai.reels.sources.alreadyAdded')} sx={{ color: 'text.secondary', mx: 1 }} />
                </Tooltip>
              ) : (
                <Tooltip title={t('ai.reels.sources.add')}>
                  <span>
                    <DuncitIconButton size="small" color="primary" aria-label={t('ai.reels.sources.addFile', { vars: { name: asset.name } })} onClick={() => add(asset)} data-testid={`reel-library-add-${asset.id}`}>
                      <AddIcon fontSize="small" />
                    </DuncitIconButton>
                  </span>
                </Tooltip>
              );
              return (
                <ListItem key={asset.id} secondaryAction={action} sx={{ gap: 1.5, py: 0.75, pr: 7 }} data-testid={`reel-library-file-${asset.id}`}>
                  <MediaThumb kind={THUMB_KIND[familyOf(asset.kind)]} src={asset.thumbnail_url} />
                  <ListItemText primary={asset.name} secondary={formatBytes(asset.size_bytes)} slotProps={TEXT_SLOTS} />
                </ListItem>
              );
            })}
          </List>
        )}
        {total > rows.length && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', px: 2, py: 1 }} data-testid="reel-library-more">
            {t('ai.reels.library.more', { vars: { shown: rows.length, total } })}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}
