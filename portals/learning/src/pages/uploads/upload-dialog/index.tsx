import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { PageErrorBoundary, useTranslation } from '@duncit/shell';
import type { VideoUploadDialogProps } from '../types';
import { useSaveVideo } from './useSaveVideo';
import VideoForm, { VIDEO_FORM_ID } from './video.form';
import { blankVideoValues, toVideoValues } from './video.types';

/**
 * The dialog that adds a training video, or edits one: files with progress,
 * the words, the filing under a console and playlist, and the chapters. A
 * page's "Add upload" button passes its console and playlist as `defaults`.
 */
export default function VideoUploadDialog({ open, onClose, defaults, video, onSaved }: Readonly<VideoUploadDialogProps>) {
  const { t } = useTranslation();
  const { saving, error, save, reset } = useSaveVideo({ video, onSaved });
  const close = () => {
    if (saving) return;
    reset();
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="lg" scroll="paper" aria-labelledby="learning-video-title">
      <DialogTitle id="learning-video-title">{t(video ? 'learning.uploads.editTitle' : 'learning.uploads.addTitle')}</DialogTitle>
      <DialogContent dividers>
        <PageErrorBoundary>
          <VideoForm
            key={video?.id ?? 'new'}
            initialValues={video ? toVideoValues(video) : blankVideoValues(defaults)}
            errorMessage={error}
            current={video}
            onSubmit={async (values, captions) => {
              if (await save(values, captions)) onClose();
            }}
          />
        </PageErrorBoundary>
      </DialogContent>
      <DialogActions>
        <DuncitButton variant="text" onClick={close} disabled={saving}>
          {t('learning.uploads.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form={VIDEO_FORM_ID} variant="contained" loading={saving}>
          {t(saving ? 'learning.uploads.saving' : 'learning.uploads.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
