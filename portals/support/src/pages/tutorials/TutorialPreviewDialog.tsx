import { Box, Dialog, DialogContent, DialogTitle, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { videoSourceUrl } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import type { TutorialRow } from './queries';

interface Props {
  row: TutorialRow | null;
  onClose: () => void;
}

/** The learning as a member sees it: the whole video, its title and description. */
export default function TutorialPreviewDialog({ row, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Dialog open={row !== null} onClose={onClose} maxWidth="xs" fullWidth aria-labelledby="tutorial-preview-title">
      <DialogTitle id="tutorial-preview-title" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {row?.title}
        </Box>
        <DuncitIconButton size="small" aria-label={t('shell.common.close')} onClick={onClose} data-testid="tutorial-preview-close">
          <CloseIcon fontSize="small" />
        </DuncitIconButton>
      </DialogTitle>
      <DialogContent dividers>
        {row && (
          <Box
            component="video"
            src={videoSourceUrl(row.video_url)}
            poster={row.thumbnail_url || undefined}
            controls
            playsInline
            preload="metadata"
            aria-label={row.title}
            data-testid="tutorial-preview-video"
            sx={{ display: 'block', width: '100%', maxHeight: '65vh', borderRadius: 1, bgcolor: 'common.black', objectFit: 'contain' }}
          >
            <track kind="captions" />
          </Box>
        )}
        {row?.description && (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.5, whiteSpace: 'pre-line' }}>
            {row.description}
          </Typography>
        )}
      </DialogContent>
    </Dialog>
  );
}
