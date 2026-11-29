import { useDeferredValue, useId, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, ImageList, ImageListItem, ImageListItemBar, LinearProgress, Link, Stack, TextField, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { KIND_LABEL, mediaLibraryPath } from '../../media-library-page/copy';
import { MEDIA_ASSETS_TABLE, type MediaAsset, type MediaAssetKind } from '../../media-library-page/queries';

/** How many images a page of the grid shows, and the most one read may ask the server for. */
const STEP = 24;
const MAX = 100;

interface Props {
  open: boolean;
  kind: MediaAssetKind;
  title: string;
  /** The ids already chosen; their tiles show a tick. */
  selected: readonly string[];
  onPick: (asset: MediaAsset) => void;
  onClose: () => void;
}

/** A searchable grid of one kind's Media Library images; a tile is a button, so the grid works from the keyboard. */
export default function AssetPickerDialog({ open, kind, title, selected, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(STEP);
  const term = useDeferredValue(search.trim());
  const { data, loading, error } = useQuery<{ mediaAssetsTable: { rows: MediaAsset[]; total: number } }>(MEDIA_ASSETS_TABLE, {
    variables: { query: { search: term || null, page: 1, page_size: pageSize, sort_by: 'created_at', sort_dir: 'desc', filters: [{ field: 'kind', op: 'eq', value: kind, values: null }] } },
    skip: !open,
    fetchPolicy: 'cache-and-network',
  });
  const rows = data?.mediaAssetsTable.rows ?? [];
  const total = data?.mediaAssetsTable.total ?? 0;
  const kindName = t(KIND_LABEL[kind]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <TextField
            size="small"
            label={t('marketing.banners.searchImages')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            slotProps={{ htmlInput: { 'data-testid': 'asset-picker-search' } }}
          />
          <div aria-live="polite">
            {loading && rows.length === 0 && <LinearProgress aria-label={t('marketing.banners.loadingImages')} />}
            {error && <Alert severity="error">{parseApiError(error)}</Alert>}
            {!loading && !error && rows.length === 0 && (
              <Typography variant="body2" color="text.secondary" data-testid="asset-picker-empty">
                {t('marketing.banners.noImages', { vars: { kind: kindName } })}
              </Typography>
            )}
          </div>
          <ImageList cols={4} gap={8} sx={{ m: 0 }}>
            {rows.map((asset) => {
              const chosen = selected.includes(asset.id);
              return (
                <ImageListItem key={asset.id}>
                  <ButtonBase
                    focusRipple
                    onClick={() => onPick(asset)}
                    aria-pressed={chosen}
                    aria-label={t('marketing.banners.pickImage', { vars: { name: asset.name } })}
                    data-testid={`asset-tile-${asset.id}`}
                    sx={{ display: 'block', width: '100%', borderRadius: 1, outline: chosen ? 2 : 0, outlineColor: 'primary.main', '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.dark' } }}
                  >
                    <Box component="img" src={asset.thumbnail_url || asset.url} alt="" loading="lazy" sx={{ width: '100%', aspectRatio: '1', objectFit: 'contain', bgcolor: 'action.hover', display: 'block', borderRadius: 1 }} />
                    <ImageListItemBar title={asset.name} actionIcon={chosen ? <CheckCircleIcon color="primary" sx={{ mr: 1 }} aria-hidden /> : null} />
                  </ButtonBase>
                </ImageListItem>
              );
            })}
          </ImageList>
          {rows.length < total && pageSize < MAX && (
            <DuncitButton variant="outlined" onClick={() => setPageSize((current) => Math.min(MAX, current + STEP))} disabled={loading} sx={{ alignSelf: 'center' }} data-testid="asset-picker-more">
              {t('marketing.banners.loadMore')}
            </DuncitButton>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Link component={RouterLink} to={mediaLibraryPath(kind)} target="_blank" rel="noopener noreferrer">
          {t('marketing.banners.openLibrary')}
        </Link>
        <DuncitButton onClick={onClose} data-testid="asset-picker-done">
          {t('marketing.banners.done')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
