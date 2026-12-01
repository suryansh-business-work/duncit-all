import { useId, useMemo, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import type { PlayerRef } from '@remotion/player';
import { useTranslation } from '@duncit/app-settings';
import type { TimelineDraft } from '../draft/useTimelineDraft';
import { moveItem, nudgeItem, rangeOf, resizeItem, type Media, type Selection } from '../edits';
import type { Seek } from '../preview/useSeek';
import { LABEL_WIDTH, LANE_HEIGHT, snap, snapTargets } from './geometry';
import TimelineBlock, { type BlockActions } from './TimelineBlock';
import TimeRuler, { Playhead } from './TimeRuler';
import { tracksOf } from './tracks';

interface Props {
  draft: TimelineDraft;
  media: Media;
  player: PlayerRef | null;
  seek: Seek;
  zoom: number;
  snapping: boolean;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
}

/** A track's name, which stays in sight while the tracks scroll sideways under it. */
function TrackRow({ title, height, children }: Readonly<{ title: string; height?: number; children: ReactNode }>) {
  return (
    <Box sx={{ display: 'flex', borderBottom: 1, borderColor: 'divider' }}>
      <Box sx={{ position: 'sticky', left: 0, zIndex: 4, width: LABEL_WIDTH, flexShrink: 0, px: 1, py: 0.5, bgcolor: 'background.paper', borderRight: 1, borderColor: 'divider' }}>
        <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
          {title}
        </Typography>
      </Box>
      <Box sx={{ position: 'relative', flex: 1, height }}>{children}</Box>
    </Box>
  );
}

const sameItem = (a: Selection | null, b: Selection): boolean => a?.kind === b.kind && a.id === b.id;

/** The video as tracks drawn to scale: the recordings, and everything laid over them. */
export default function TimelinePanel({ draft, media, player, seek, zoom, snapping, selection, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const hintId = useId();
  const { timeline, apply } = draft;
  const tracks = useMemo(() => tracksOf(timeline, draft.media, t), [draft.media, t, timeline]);

  const actions = useMemo<BlockActions>(
    () => ({
      onSelect: (block) => onSelect(block.selection),
      onMove: (block, ms) => apply((current) => moveItem(current, media, block.selection, ms)),
      onNudge: (block, byMs) => apply((current) => nudgeItem(current, media, block.selection, byMs)),
      onResize: (block, edge, ms) => apply((current) => resizeItem(current, media, block.selection, edge, ms)),
      rangeOf: (block, edge) => rangeOf(timeline, media, block.selection, edge),
      snap: (block, ms) => (snapping ? snap(ms, [...snapTargets(timeline, block.selection), seek.now()], zoom) : ms),
    }),
    [apply, media, onSelect, seek, snapping, timeline, zoom],
  );

  return (
    <Box component="section" aria-label={t('simulatorEditor.timeline.title')} sx={{ flex: 1, minHeight: 0, overflow: 'auto' }} data-testid="simulator-timeline">
      <Typography id={hintId} variant="caption" component="p" sx={{ px: 1, py: 0.5, color: 'text.secondary' }}>
        {t('simulatorEditor.timeline.keysHint')}
      </Typography>
      <Box sx={{ position: 'relative', minWidth: '100%', width: 'max-content' }}>
        <TrackRow title={t('simulatorEditor.timeline.time')}>
          <TimeRuler timeline={timeline} player={player} seek={seek} zoom={zoom} />
        </TrackRow>
        {tracks.map((track) => (
          <TrackRow key={track.key} title={track.title} height={track.lanes * LANE_HEIGHT}>
            {track.blocks.length === 0 && (
              <Typography variant="caption" sx={{ position: 'absolute', left: 8, top: 6, color: 'text.secondary', userSelect: 'none' }}>
                {t('simulatorEditor.timeline.emptyTrack')}
              </Typography>
            )}
            {track.blocks.map((block) => (
              <TimelineBlock
                key={`${block.selection.kind}:${block.selection.id}`}
                block={block}
                tone={track.tone}
                zoom={zoom}
                selected={sameItem(selection, block.selection)}
                hintId={hintId}
                actions={actions}
              />
            ))}
          </TrackRow>
        ))}
        <Playhead timeline={timeline} player={player} zoom={zoom} offsetPx={LABEL_WIDTH} />
      </Box>
    </Box>
  );
}
