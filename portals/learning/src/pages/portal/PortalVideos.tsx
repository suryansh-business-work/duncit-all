import { useMemo, useState } from 'react';
import { Alert, Button, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import CardGridSkeleton from '../../components/CardGridSkeleton';
import LabeledProgress from '../../components/LabeledProgress';
import { formatHours, secondsToHours } from '../../lib/format';
import { percentOf } from '../../lib/learning';
import { useIsLearningManager } from '../../lib/useIsLearningManager';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import PlaylistAccordion, { playlistSectionId } from './PlaylistAccordion';
import PortalSearchResults from './PortalSearchResults';
import PortalToolbar from './PortalToolbar';
import { usePlaylists } from './usePlaylists';

export interface PortalVideosProps {
  portal: string;
  /** The console's name in the reader's words. */
  name: string;
  /** All of the console's video time, in seconds. */
  totalSeconds: number;
}

/** The Videos tab of a console: the toolbar, its overall bar and a section per playlist (or the search results). */
export default function PortalVideos({ portal, name, totalSeconds }: Readonly<PortalVideosProps>) {
  const { t } = useTranslation();
  const [language, setLanguage] = useLearningLanguage();
  const [text, setText] = useState('');
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [opened, setOpened] = useState<Readonly<Record<string, boolean>>>({});
  const manager = useIsLearningManager();
  const list = usePlaylists(portal, language);
  const { playlists } = list;
  const done = playlists.reduce((sum, entry) => sum + entry.videos_completed, 0);
  const total = playlists.reduce((sum, entry) => sum + entry.videos_total, 0);
  const visible = useMemo(() => (incompleteOnly ? playlists.filter((entry) => entry.videos_completed < entry.videos_total) : playlists), [incompleteOnly, playlists]);
  // Open to start with: the first playlist still to be finished.
  const first = (visible.find((entry) => entry.videos_completed < entry.videos_total) ?? visible[0])?.slug;
  const isOpen = (slug: string) => opened[slug] ?? slug === first;

  const jump = (slug: string) => {
    setOpened((current) => ({ ...current, [slug]: true }));
    document.getElementById(playlistSectionId(slug))?.scrollIntoView?.({ block: 'start' });
  };

  const body = () => {
    if (list.loading) return <CardGridSkeleton label={t('learning.portal.loading')} />;
    if (list.forbidden) return <Alert severity="info">{t('learning.portal.noAccess')}</Alert>;
    if (list.error) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={list.retry}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('mweb.tutorials.loadFailed')}
        </Alert>
      );
    }
    if (text.trim() !== '') return <PortalSearchResults portal={portal} language={language} text={text} playlists={playlists} editable={manager} />;
    if (playlists.length === 0) return <Alert severity="info">{t('learning.portal.empty')}</Alert>;
    if (visible.length === 0) return <Alert severity="success">{t('learning.portal.noIncomplete')}</Alert>;
    return (
      <Stack spacing={2}>
        {visible.map((entry) => (
          <PlaylistAccordion
            key={entry.slug}
            portal={portal}
            language={language}
            entry={entry}
            open={isOpen(entry.slug)}
            onToggle={() => setOpened((current) => ({ ...current, [entry.slug]: !isOpen(entry.slug) }))}
            incompleteOnly={incompleteOnly}
            editable={manager}
          />
        ))}
      </Stack>
    );
  };

  return (
    <Stack spacing={2}>
      <PortalToolbar
        language={language}
        onLanguage={setLanguage}
        text={text}
        onText={setText}
        playlists={visible}
        onJump={jump}
        incompleteOnly={incompleteOnly}
        onIncompleteOnly={setIncompleteOnly}
      />
      {total > 0 && text.trim() === '' && (
        <LabeledProgress
          value={percentOf(done, total)}
          label={t('learning.portal.progressLabel', { vars: { portal: name, done, total } })}
          text={t('learning.portal.progressText', { vars: { done, total, hours: formatHours(secondsToHours(totalSeconds)) } })}
        />
      )}
      {body()}
    </Stack>
  );
}
