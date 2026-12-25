import { Box, ButtonBase, Card, Collapse, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTranslation } from '@duncit/shell';
import LabeledProgress from '../../components/LabeledProgress';
import { formatHours, secondsToHours } from '../../lib/format';
import { percentOf, playlistPath } from '../../lib/learning';
import type { LearningLanguage, LearningPlaylistSummary } from '../../lib/types';
import PlaylistHeaderActions from './PlaylistHeaderActions';
import PlaylistVideos from './PlaylistVideos';

export interface PlaylistAccordionProps {
  portal: string;
  language: LearningLanguage;
  entry: LearningPlaylistSummary;
  open: boolean;
  onToggle: () => void;
  incompleteOnly: boolean;
  editable: boolean;
}

/** The element id of a playlist's section, for the jump menu. */
export const playlistSectionId = (slug: string) => `playlist-${slug}`;

/**
 * One playlist on a console's page: a header that opens and closes it, with how
 * far along the person is, its Share / Copy link, and its videos once open.
 */
export default function PlaylistAccordion({ portal, language, entry, open, onToggle, incompleteOnly, editable }: Readonly<PlaylistAccordionProps>) {
  const { t } = useTranslation();
  const name = entry.playlist ?? t('learning.portal.unfiled');
  const total = entry.videos_total;
  const done = entry.videos_completed;
  const panelId = `${playlistSectionId(entry.slug)}-videos`;
  return (
    <Card variant="outlined" component="section" id={playlistSectionId(entry.slug)} aria-label={name} sx={{ borderRadius: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, p: 1.5 }}>
        <ButtonBase onClick={onToggle} aria-expanded={open} aria-controls={panelId} sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', textAlign: 'start', gap: 1, borderRadius: 1 }}>
          <ExpandMoreIcon sx={{ transform: open ? 'none' : 'rotate(-90deg)', transition: (theme) => theme.transitions.create('transform') }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
              {name}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('learning.playlist.meta', { count: total, vars: { hours: formatHours(secondsToHours(entry.total_seconds)) } })}
            </Typography>
          </Box>
        </ButtonBase>
        <PlaylistHeaderActions name={name} leadId={entry.lead_id} openTo={entry.playlist ? playlistPath(portal, entry.slug) : null} />
      </Stack>
      <Box sx={{ px: 1.5, pb: 1.5 }}>
        <LabeledProgress
          value={percentOf(done, total)}
          label={t('learning.playlist.progressLabel', { vars: { playlist: name, done, total } })}
          text={t('learning.playlist.progress', { vars: { done, total } })}
        />
      </Box>
      <Collapse in={open} unmountOnExit id={panelId}>
        <Box sx={{ px: 1.5, pb: 1.5 }}>
          <PlaylistVideos portal={portal} language={language} slug={entry.slug} label={name} total={total} incompleteOnly={incompleteOnly} editable={editable} />
        </Box>
      </Collapse>
    </Card>
  );
}
