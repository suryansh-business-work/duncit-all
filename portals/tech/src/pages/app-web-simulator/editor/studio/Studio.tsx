import { useCallback, useMemo, useState } from 'react';
import { Box, Paper } from '@mui/material';
import type { PlayerRef } from '@remotion/player';
import { useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import { FillViewport } from '@duncit/ui';
import type { Timeline } from '../../composition/timeline';
import type { VideoProject } from '../queries';
import StudioDialogs from './dialogs/StudioDialogs';
import { lengthsOf } from './draft/project';
import { useTimelineDraft } from './draft/useTimelineDraft';
import EditToolbar, { type StudioDialog } from './EditToolbar';
import type { Selection } from './edits';
import SidePanel, { type SideTab } from './inspector/SidePanel';
import LeaveGuard from './LeaveGuard';
import PreviewPane from './preview/PreviewPane';
import { useSeek } from './preview/useSeek';
import { SaveProblem } from './SaveStatus';
import StudioHeader from './StudioHeader';
import { ZOOM } from './timeline/geometry';
import TimelinePanel from './timeline/TimelinePanel';
import { useShortcuts } from './useShortcuts';
import { useStudioActions } from './useStudioActions';

interface Props {
  project: VideoProject;
  timeline: Timeline;
  onReload: () => void;
}

/** The picture, its settings and its timeline, on one screen: choose something, change it, watch it. */
export default function Studio({ project, timeline, onReload }: Readonly<Props>) {
  const { t } = useTranslation();
  const draft = useTimelineDraft(project, timeline);
  const media = useMemo(() => lengthsOf(draft.media), [draft.media]);
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [player, setPlayer] = useState<PlayerRef | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [dialog, setDialog] = useState<StudioDialog | null>(null);
  const [zoom, setZoom] = useState<number>(ZOOM.start);
  const [snapping, setSnapping] = useState(true);
  const seek = useSeek(player, draft.timeline);

  const items = useMemo<DuncitTabItem<SideTab>[]>(
    () => [
      { value: 'item', label: t('simulatorEditor.inspector.item') },
      { value: 'brand', label: t('simulatorEditor.inspector.brand') },
      { value: 'output', label: t('simulatorEditor.inspector.output') },
    ],
    [t],
  );
  const tabs = useTabParam<SideTab>({ items, fallback: 'item', param: 'panel' });
  const showTab = tabs.onChange;
  const select = useCallback(
    (next: Selection | null) => {
      setSelection(next);
      if (next) showTab('item');
    },
    [showTab],
  );
  const closeDialog = useCallback(() => setDialog(null), []);
  const retry = useCallback(() => draft.flush(), [draft]);

  const actions = useStudioActions({ id: project.id, draft, media, seek, selection, onSelect: select });
  const removeSelected = actions.remove;
  // What had the focus is gone with it; the keys go on working from the editor itself.
  const remove = useCallback(() => {
    removeSelected();
    box?.focus();
  }, [box, removeSelected]);
  useShortcuts(box, { toggle: seek.toggle, step: seek.step, undo: draft.undo, redo: draft.redo, split: actions.split, remove });

  return (
    <FillViewport>
      <Paper ref={setBox} tabIndex={-1} variant="outlined" sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }} data-testid="simulator-studio">
        <StudioHeader id={project.id} name={project.name} timeline={draft.timeline} saveState={draft.saveState} onOpen={setDialog} />
        <SaveProblem state={draft.saveState} onRetry={retry} onReload={onReload} />
        <Box sx={{ flex: 3, minHeight: 0, display: 'flex', flexDirection: { xs: 'column', md: 'row' } }}>
          <Box sx={{ flex: 1, minWidth: 0, minHeight: 0 }}>
            <PreviewPane timeline={draft.timeline} media={draft.media} player={player} seek={seek} onPlayer={setPlayer} />
          </Box>
          <Box sx={{ width: { xs: '100%', md: 340 }, minHeight: 0, borderLeft: 1, borderColor: 'divider' }}>
            <SidePanel tabs={tabs} draft={draft} media={media} selection={selection} />
          </Box>
        </Box>
        <Box sx={{ flex: 2, minHeight: 0, display: 'flex', flexDirection: 'column', borderTop: 1, borderColor: 'divider' }}>
          <EditToolbar
            draft={draft}
            actions={actions}
            selection={selection}
            zoom={zoom}
            snapping={snapping}
            onZoom={setZoom}
            onSnapping={setSnapping}
            onOpen={setDialog}
            onRemove={remove}
          />
          <TimelinePanel draft={draft} media={media} player={player} seek={seek} zoom={zoom} snapping={snapping} selection={selection} onSelect={select} />
        </Box>
      </Paper>
      <StudioDialogs open={dialog} id={project.id} draft={draft} actions={actions} onClose={closeDialog} />
      <LeaveGuard active={draft.unsaved} />
    </FillViewport>
  );
}
