import { Link as RouterLink, Navigate, useLocation } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Button } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { Loader } from '@duncit/ui';
import { playlistPath, watchPath } from '../../lib/learning';
import { STAFF_LEARNING_LINK } from '../../lib/queries';
import type { LearningLinkData } from '../../lib/types';
import { useLearningLanguage } from '../../lib/useLearningLanguage';

/**
 * A short permanent playlist link (`/l/:id`): asks where the video's playlist
 * lives today, in the viewer's language, and goes there.
 */
export default function PlaylistLinkPage({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const location = useLocation();
  const [language] = useLearningLanguage();
  const { data, loading } = useQuery<LearningLinkData>(STAFF_LEARNING_LINK, { variables: { tutorial_id: id, language }, fetchPolicy: 'cache-and-network' });
  const link = data?.staffLearningLink;
  if (link) {
    const to = link.slug ? playlistPath(link.portal, link.slug) : watchPath(link.tutorial_id, { portal: link.portal });
    return <Navigate to={to} replace state={location.state} />;
  }
  if (loading) return <Loader variant="page" />;
  return (
    <Alert
      severity="info"
      action={
        <Button color="inherit" size="small" component={RouterLink} to="/">
          {t('learning.portal.back')}
        </Button>
      }
    >
      {t('learning.playlist.missing')}
    </Alert>
  );
}
