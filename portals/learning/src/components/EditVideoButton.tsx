import { lazy, Suspense, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { CircularProgress, Tooltip } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { refreshLearningLists } from '../lib/cache';
import { LEARNING_PORTAL_LOGGER } from '../lib/learning';
import { LEARNING_VIDEO } from '../pages/uploads/queries';
import type { LearningVideoRow } from '../pages/uploads/types';

// Managers only, and heavy (files, chapters, captions): its code loads when the dialog is first opened.
const VideoUploadDialog = lazy(() => import('../pages/uploads').then((module) => ({ default: module.VideoUploadDialog })));

/** Edit this video where it is listed: its record is read from the server (which checks the manager may), then the upload dialog opens on it. */
export default function EditVideoButton({ tutorialId, title }: Readonly<{ tutorialId: string; title: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [video, setVideo] = useState<LearningVideoRow | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const label = t('learning.video.edit', { vars: { title } });

  const show = async () => {
    setLoading(true);
    try {
      const { data } = await client.query<{ learningVideo: LearningVideoRow | null }>({ query: LEARNING_VIDEO, variables: { tutorial_id: tutorialId }, fetchPolicy: 'network-only' });
      if (!data?.learningVideo) throw new Error('learning-no-answer');
      setVideo(data.learningVideo);
      setOpen(true);
    } catch (cause) {
      LEARNING_PORTAL_LOGGER.warn('LearningEdit', 'loadVideo', { message: String(cause), tutorialId });
      notifyError(t('learning.video.editFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Tooltip title={label}>
        <DuncitIconButton size="small" aria-label={label} disabled={loading} onClick={() => fireAndForget(show(), LEARNING_PORTAL_LOGGER, 'LearningEdit', 'open')}>
          {loading ? <CircularProgress size={16} color="inherit" /> : <EditOutlinedIcon fontSize="small" />}
        </DuncitIconButton>
      </Tooltip>
      {video && (
        <Suspense fallback={null}>
          <VideoUploadDialog open={open} onClose={() => setOpen(false)} video={video} onSaved={() => refreshLearningLists(client)} />
        </Suspense>
      )}
    </>
  );
}
