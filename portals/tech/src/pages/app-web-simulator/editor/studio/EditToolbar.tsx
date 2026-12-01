import { Divider, Slider, Stack, ToggleButton, Tooltip } from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import BlurOnIcon from '@mui/icons-material/BlurOn';
import CallMergeIcon from '@mui/icons-material/CallMerge';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import ContentCutIcon from '@mui/icons-material/ContentCut';
import DeleteIcon from '@mui/icons-material/Delete';
import FlagIcon from '@mui/icons-material/Flag';
import GridGoldenratioIcon from '@mui/icons-material/GridGoldenratio';
import MicIcon from '@mui/icons-material/Mic';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import RedoIcon from '@mui/icons-material/Redo';
import TextFieldsIcon from '@mui/icons-material/TextFields';
import UndoIcon from '@mui/icons-material/Undo';
import VideoCallIcon from '@mui/icons-material/VideoCall';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import { useTranslation } from '@duncit/app-settings';
import type { TimelineDraft } from './draft/useTimelineDraft';
import { nextPart, type Selection } from './edits';
import { ZOOM } from './timeline/geometry';
import ToolButton from './ToolButton';
import type { StudioActions } from './useStudioActions';

/** The dialogs the toolbar opens. */
export type StudioDialog = 'recording' | 'VOICE' | 'MUSIC' | 'IMAGE' | 'autoEdit' | 'versions' | 'render';

interface Props {
  draft: TimelineDraft;
  actions: StudioActions;
  selection: Selection | null;
  zoom: number;
  snapping: boolean;
  onZoom: (zoom: number) => void;
  onSnapping: (on: boolean) => void;
  onOpen: (dialog: StudioDialog) => void;
  onRemove: () => void;
}

const Line = () => <Divider orientation="vertical" flexItem />;

/** What changes the timeline: step back, cut, add, and how closely it is shown. */
export default function EditToolbar({ draft, actions, selection, zoom, snapping, onZoom, onSnapping, onOpen, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const joins = selection?.kind === 'clip' && nextPart(draft.timeline, selection.id) !== null;
  return (
    <Stack direction="row" role="toolbar" aria-label={t('simulatorEditor.toolbar.label')} sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 0.5, px: 1, py: 0.5, borderBottom: 1, borderColor: 'divider' }}>
      <ToolButton label={t('simulatorEditor.toolbar.undo')} disabled={!draft.canUndo} onClick={draft.undo}>
        <UndoIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.redo')} disabled={!draft.canRedo} onClick={draft.redo}>
        <RedoIcon />
      </ToolButton>
      <Line />
      <ToolButton label={t('simulatorEditor.toolbar.split')} disabled={draft.timeline.clips.length === 0} onClick={actions.split}>
        <ContentCutIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.merge')} disabled={!joins} onClick={actions.merge}>
        <CallMergeIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.remove')} disabled={!selection} onClick={onRemove}>
        <DeleteIcon />
      </ToolButton>
      <Line />
      <ToolButton label={t('simulatorEditor.toolbar.addText')} onClick={() => actions.add('text')}>
        <TextFieldsIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addZoom')} onClick={() => actions.add('zoom')}>
        <ZoomInIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addBlur')} onClick={() => actions.add('blur')}>
        <BlurOnIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addCaption')} onClick={() => actions.add('caption')}>
        <ClosedCaptionIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addMarker')} onClick={() => actions.add('marker')}>
        <FlagIcon />
      </ToolButton>
      <Line />
      <ToolButton label={t('simulatorEditor.toolbar.addRecording')} onClick={() => onOpen('recording')}>
        <VideoCallIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addVoice')} onClick={() => onOpen('VOICE')}>
        <MicIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addMusic')} onClick={() => onOpen('MUSIC')}>
        <MusicNoteIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.addImage')} onClick={() => onOpen('IMAGE')}>
        <AddPhotoAlternateIcon />
      </ToolButton>
      <ToolButton label={t('simulatorEditor.toolbar.autoEdit')} onClick={() => onOpen('autoEdit')}>
        <AutoFixHighIcon />
      </ToolButton>
      <Line />
      <Tooltip title={t('simulatorEditor.toolbar.snap')}>
        <ToggleButton value="snap" size="small" selected={snapping} onChange={() => onSnapping(!snapping)} aria-label={t('simulatorEditor.toolbar.snap')}>
          <GridGoldenratioIcon fontSize="small" />
        </ToggleButton>
      </Tooltip>
      <Slider
        size="small"
        min={ZOOM.min}
        max={ZOOM.max}
        step={ZOOM.step}
        value={zoom}
        onChange={(_event, value) => onZoom(Number(value))}
        aria-label={t('simulatorEditor.toolbar.zoom')}
        sx={{ width: 120, ml: 1 }}
      />
    </Stack>
  );
}
