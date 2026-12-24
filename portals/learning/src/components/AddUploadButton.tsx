import { lazy, Suspense, useState } from 'react';
import { useLocation } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import UploadOutlinedIcon from '@mui/icons-material/UploadOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { useUploadDefaults } from '../layout/uploadDefaults';
import { refreshLearningLists } from '../lib/cache';
import { UPLOADS_PATH } from '../lib/learning';

// Managers only, and heavy (files, chapters, captions): its code loads when the dialog is first opened.
const VideoUploadDialog = lazy(() => import('../pages/uploads').then((module) => ({ default: module.VideoUploadDialog })));

/**
 * "Add upload" in the header of every page, for Learning managers (the shell
 * mounts it for them only). It opens the upload dialog filed under the console
 * and playlist of the page that is open, and refreshes the lists on show once
 * the video is saved. The uploads page has its own button, so it is hidden there.
 */
export default function AddUploadButton() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const client = useApolloClient();
  const defaults = useUploadDefaults();
  const [open, setOpen] = useState(false);
  // Kept mounted after the first open so closing it does not cut its exit animation short.
  const [loaded, setLoaded] = useState(false);
  if (pathname.startsWith(UPLOADS_PATH)) return null;

  const show = () => {
    setLoaded(true);
    setOpen(true);
  };
  return (
    <>
      <DuncitButton size="small" variant="contained" startIcon={<UploadOutlinedIcon />} onClick={show}>
        {t('learning.uploads.add')}
      </DuncitButton>
      {loaded && (
        <Suspense fallback={null}>
          <VideoUploadDialog open={open} onClose={() => setOpen(false)} defaults={defaults} onSaved={() => refreshLearningLists(client)} />
        </Suspense>
      )}
    </>
  );
}
