import { Link as RouterLink } from 'react-router';
import { Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import HistoryIcon from '@mui/icons-material/History';
import MovieCreationIcon from '@mui/icons-material/MovieCreation';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { timelineLength, type Timeline } from '../../composition/timeline';
import { clock, pixels } from '../../shared/format';
import { SIMULATOR_PATHS, generationPath } from '../../shared/paths';
import type { SaveState } from './draft/useTimelineDraft';
import type { StudioDialog } from './EditToolbar';
import { SaveStatus } from './SaveStatus';

interface Props {
  id: string;
  name: string;
  timeline: Timeline;
  saveState: SaveState;
  onOpen: (dialog: StudioDialog) => void;
}

/** Which video this is, whether it is saved, and where it goes from here. */
export default function StudioHeader({ id, name, timeline, saveState, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1, px: 1, py: 0.5, borderBottom: 1, borderColor: 'divider' }}>
      <DuncitIconButton component={RouterLink} to={SIMULATOR_PATHS.editor} size="small" aria-label={t('simulatorEditor.studio.back')}>
        <ArrowBackIcon />
      </DuncitIconButton>
      <Stack sx={{ flex: { xs: '1 1 calc(100% - 48px)', sm: 1 }, minWidth: 160 }}>
        <Typography variant="subtitle1" component="h1" noWrap sx={{ fontWeight: 700 }}>
          {name}
        </Typography>
        <Stack direction="row" spacing={1.5}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('simulatorEditor.studio.facts', { vars: { length: clock(timelineLength(timeline)), size: pixels(timeline.width, timeline.height) } })}
          </Typography>
          <SaveStatus state={saveState} />
        </Stack>
      </Stack>
      <DuncitButton size="small" startIcon={<HistoryIcon />} onClick={() => onOpen('versions')}>
        {t('simulatorEditor.studio.versions')}
      </DuncitButton>
      <DuncitButton size="small" component={RouterLink} to={generationPath(id)} startIcon={<RecordVoiceOverIcon />}>
        {t('simulatorEditor.studio.generation')}
      </DuncitButton>
      <DuncitButton size="small" variant="contained" startIcon={<MovieCreationIcon />} onClick={() => onOpen('render')}>
        {t('simulatorEditor.studio.render')}
      </DuncitButton>
    </Stack>
  );
}
