import { Link as RouterLink } from 'react-router';
import { Alert, Button, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import LanguageToggle from '../../components/LanguageToggle';
import { useRegisterUploadDefaults } from '../../layout/uploadDefaults';
import { groupByPlaylist, matchesSlug, portalName, portalPath } from '../../lib/learning';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import CardsState from './CardsState';
import PlaylistSection from './PlaylistSection';
import { useLearningCards } from './useLearningCards';

/** One playlist of a console (`/p/:portal/list/:slug`), on its own page: its address, its progress and its videos in order. */
export default function PlaylistPage({ portal, slug }: Readonly<{ portal: string; slug: string }>) {
  const { t } = useTranslation();
  const [language, setLanguage] = useLearningLanguage();
  const pages = useLearningCards(portal, '', language);
  const section = groupByPlaylist(pages.rows).find((candidate) => matchesSlug(candidate.label, slug));
  useRegisterUploadDefaults(portal, section?.label);
  const name = portalName(t, { portal });
  return (
    <Stack spacing={2}>
      <Button component={RouterLink} to={portalPath(portal)} startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }}>
        {t('learning.playlist.back', { vars: { portal: name } })}
      </Button>
      <PageHeader
        title={section?.label ?? t('learning.playlist.title')}
        subtitle={t('learning.playlist.subtitle', { vars: { portal: name } })}
        actions={<LanguageToggle value={language} onChange={setLanguage} />}
      />
      <CardsState pages={pages} empty={t('learning.playlist.missing')}>
        {section ? <PlaylistSection portal={portal} section={section} /> : <Alert severity="info">{t('learning.playlist.missing')}</Alert>}
      </CardsState>
    </Stack>
  );
}
