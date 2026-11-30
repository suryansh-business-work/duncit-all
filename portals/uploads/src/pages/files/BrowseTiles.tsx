import { Card, CardActionArea, CardContent, Grid, Stack, Typography } from '@mui/material';
import FolderIcon from '@mui/icons-material/Folder';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import FileThumb from '../../components/FileThumb';
import { formatCount } from '../../lib/format';
import { MEDIA_STORE, vocabularyColors, vocabularyLabel } from '../../lib/labels';
import { isOpenPicture, type BrowseFolder, type FileRow } from './queries';

const STORE_COLORS = vocabularyColors(MEDIA_STORE);
const TILE_SIZE = { xs: 12, sm: 6, md: 4, lg: 3 } as const;

/** One sub-folder: a button that opens it, with how many files and how much space it holds. */
export function FolderTile({ folder, onOpen }: Readonly<{ folder: BrowseFolder; onOpen: (path: string) => void }>) {
  const { t, locale } = useTranslation();
  return (
    <Grid size={TILE_SIZE}>
      <Card variant="outlined">
        <CardActionArea onClick={() => onOpen(folder.path)} data-testid={`uploads-folder-${folder.path}`}>
          <CardContent>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <FolderIcon color="primary" aria-hidden />
              <Stack sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                  {folder.name}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t('uploads.files.folderValue', { vars: { files: formatCount(folder.files, locale), size: formatBytes(folder.bytes) } })}
                </Typography>
              </Stack>
            </Stack>
          </CardContent>
        </CardActionArea>
      </Card>
    </Grid>
  );
}

/** One file: a button that opens its details, with its picture, size and store. */
export function FileCard({ file, onOpen }: Readonly<{ file: FileRow; onOpen: (row: FileRow) => void }>) {
  const { t } = useTranslation();
  return (
    <Grid size={TILE_SIZE}>
      <Card variant="outlined">
        <CardActionArea onClick={() => onOpen(file)} data-testid={`uploads-file-${file.id}`}>
          <CardContent>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <FileThumb kind={file.kind} url={file.url} size={6} showImage={isOpenPicture(file)} />
              <Stack spacing={0.5} sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                  {file.file_name}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {formatBytes(file.size_bytes)}
                  </Typography>
                  <StatusChip status={file.store} colorMap={STORE_COLORS} label={vocabularyLabel(MEDIA_STORE, file.store, t)} />
                </Stack>
              </Stack>
            </Stack>
          </CardContent>
        </CardActionArea>
      </Card>
    </Grid>
  );
}
