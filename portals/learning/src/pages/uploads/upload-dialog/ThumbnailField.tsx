import { Box, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import ImageIcon from '@mui/icons-material/ImageOutlined';
import MovieIcon from '@mui/icons-material/MovieCreationOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import FilePickButton from './FilePickButton';

interface Props {
  url: string;
  title: string;
  uploading: boolean;
  error: string | null;
  fieldError?: string;
  /** True once a video file has been picked in this dialog: a frame can be taken from it. */
  canPickFrame: boolean;
  onImage: (file: File) => void;
  onPickFrame: () => void;
  onRemove: () => void;
}

/** The poster image: pick one, take a frame of the video, or remove it. */
export default function ThumbnailField({ url, title, uploading, error, fieldError, canPickFrame, onImage, onPickFrame, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const problem = error ?? fieldError;
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="span">
        {t('learning.uploads.fieldThumbnail')}
      </Typography>
      {url && (
        <Box
          component="img"
          src={url}
          alt={title || t('learning.uploads.fieldThumbnail')}
          sx={{ width: '100%', maxWidth: (theme) => theme.spacing(40), aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, bgcolor: 'action.hover' }}
        />
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <FilePickButton
          testId="upload-thumbnail"
          label={t(url ? 'learning.uploads.replaceThumbnail' : 'learning.uploads.chooseThumbnail')}
          accept="image/*"
          startIcon={<ImageIcon />}
          loading={uploading}
          onFile={onImage}
        />
        {canPickFrame && (
          <DuncitButton variant="outlined" size="small" startIcon={<MovieIcon />} disabled={uploading} onClick={onPickFrame} data-testid="upload-thumbnail-frame">
            {t('learning.uploads.pickFrame')}
          </DuncitButton>
        )}
        {url && (
          <DuncitButton variant="text" size="small" color="error" startIcon={<DeleteIcon />} disabled={uploading} onClick={onRemove} data-testid="upload-thumbnail-remove">
            {t('learning.uploads.removeThumbnail')}
          </DuncitButton>
        )}
      </Stack>
      {uploading && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {t('learning.uploads.thumbnailUploading')}
        </Typography>
      )}
      {problem && (
        <Typography variant="caption" role="alert" sx={{ color: 'error.main' }}>
          {problem}
        </Typography>
      )}
    </Stack>
  );
}
