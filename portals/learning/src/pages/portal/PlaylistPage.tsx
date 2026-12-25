import { Link as RouterLink, Navigate, useLocation } from 'react-router';
import { Alert, Button, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import LabeledProgress from '../../components/LabeledProgress';
import LanguageToggle from '../../components/LanguageToggle';
import CardGridSkeleton from '../../components/CardGridSkeleton';
import { useRegisterUploadDefaults } from '../../layout/uploadDefaults';
import { percentOf, playlistLinkPath, portalName, portalPath } from '../../lib/learning';
import { useIsLearningManager } from '../../lib/useIsLearningManager';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import PlaylistHeaderActions from './PlaylistHeaderActions';
import PlaylistVideos from './PlaylistVideos';
import { findPlaylist, usePlaylists } from './usePlaylists';

/** Set on the redirect through `/l/…`, so a link that still finds nothing stops there. */
export const RELINKED_STATE = { relinked: true } as const;

/** One playlist of a console (`/p/:portal/list/:slug`), on its own page: its short link, its progress and its videos in order. */
export default function PlaylistPage({ portal, slug }: Readonly<{ portal: string; slug: string }>) {
  const { t } = useTranslation();
  const location = useLocation();
  const [language, setLanguage] = useLearningLanguage();
  const manager = useIsLearningManager();
  const list = usePlaylists(portal, language);
  const entry = findPlaylist(list.playlists, slug);
  const relinked = Boolean((location.state as { relinked?: boolean } | null)?.relinked);
  // A link written in the other language's name: find it there, then come back through its short link.
  const lookAcross = list.ready && !entry && !relinked;
  const other = usePlaylists(portal, language === 'hi' ? 'en' : 'hi', !lookAcross);
  const elsewhere = lookAcross ? findPlaylist(other.playlists, slug) : undefined;
  useRegisterUploadDefaults(portal, entry?.playlist);
  const name = portalName(t, { portal });
  const title = entry?.playlist ?? t('learning.playlist.title');
  if (elsewhere) return <Navigate to={playlistLinkPath(elsewhere.lead_id)} replace state={RELINKED_STATE} />;

  const back = (
    <Button component={RouterLink} to={portalPath(portal)} startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }}>
      {t('learning.playlist.back', { vars: { portal: name } })}
    </Button>
  );
  const body = () => {
    if (list.loading || (lookAcross && other.loading)) return <CardGridSkeleton label={t('learning.portal.loading')} />;
    if (list.forbidden) return <Alert severity="info">{t('learning.portal.noAccess')}</Alert>;
    if (list.error) {
      return (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={list.retry}>{t('mweb.tutorials.retry')}</Button>}>
          {t('mweb.tutorials.loadFailed')}
        </Alert>
      );
    }
    if (!entry) {
      return (
        <Alert severity="info" action={<Button color="inherit" size="small" component={RouterLink} to={portalPath(portal)}>{t('learning.playlist.back', { vars: { portal: name } })}</Button>}>
          {t('learning.playlist.missing')}
        </Alert>
      );
    }
    const done = entry.videos_completed;
    const total = entry.videos_total;
    return (
      <Stack spacing={2}>
        <LabeledProgress
          value={percentOf(done, total)}
          label={t('learning.playlist.progressLabel', { vars: { playlist: title, done, total } })}
          text={t('learning.playlist.progress', { vars: { done, total } })}
        />
        <PlaylistVideos portal={portal} language={language} slug={entry.slug} label={title} total={total} editable={manager} />
      </Stack>
    );
  };

  return (
    <Stack spacing={2}>
      {back}
      <PageHeader
        title={title}
        subtitle={t('learning.playlist.subtitle', { vars: { portal: name } })}
        actions={
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <LanguageToggle value={language} onChange={setLanguage} />
            {entry && <PlaylistHeaderActions name={title} leadId={entry.lead_id} />}
          </Stack>
        }
      />
      {body()}
    </Stack>
  );
}
