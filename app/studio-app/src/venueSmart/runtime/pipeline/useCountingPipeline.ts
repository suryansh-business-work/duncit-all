import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ackBatch,
  createPipelineState,
  pausePipeline,
  processFrame,
  resumePipeline,
  sealBatch,
  shouldSealBatch,
  type PipelineState,
  type Track,
  type VisionFps,
} from '@duncit/venue-vision';

import { asRawOutputs, type DetectorOutputs } from '../model/outputs';
import { footfallItemOf, gapItemsOf, occupancyUpdatesOf, streamIdOf } from '../sync/payloads';
import type { OutboxAdd } from '../sync/useOutboxSync';
import { pipelineConfigOf, type RuntimeCamera } from './cameraConfig';
import { averageMs } from './fpsPolicy';

/** How often a door batch is checked for closing when no frame comes (a still door still reports). */
export const SEAL_CHECK_MS = 5_000;

export interface PipelineView {
  totals: { in: number; out: number; insideNow: number };
  /** The people tracked in the latest frame, for the boxes on the preview. */
  tracks: Track[];
  /** Tables seen occupied now. */
  occupied: string[];
  /** The model's average time per frame, or null before the first frame. */
  avgMs: number | null;
  /** At least one frame went through since the screen opened. */
  running: boolean;
}

const START_VIEW: PipelineView = {
  totals: { in: 0, out: 0, insideNow: 0 },
  tracks: [],
  occupied: [],
  avgMs: null,
  running: false,
};

/**
 * venue-vision's frame-by-frame counting, on the JS thread with the model's
 * numbers: tracks people, counts door crossings, watches the table zones, and
 * hands each closed batch and table change to the outbox. Nothing is counted
 * while `counting` is false (no lease, paused): that stretch is a pause.
 */
export function useCountingPipeline(
  camera: RuntimeCamera,
  fps: VisionFps,
  counting: boolean,
  add: (items: OutboxAdd) => void,
) {
  const config = useMemo(() => pipelineConfigOf(camera, fps), [camera, fps]);
  const [initial] = useState(() => {
    const startedAt = Date.now();
    return createPipelineState(streamIdOf(camera.id, startedAt), startedAt);
  });
  const state = useRef<PipelineState>(initial);
  const [view, setView] = useState<PipelineView>(START_VIEW);

  const seal = useCallback(
    (at: number, force: boolean) => {
      if (!force && !shouldSealBatch(state.current.counts, at, config.counts)) return;
      const sealed = sealBatch(state.current.counts, at);
      const footfall = footfallItemOf(sealed.batch, at);
      add({ footfall: footfall ? [footfall] : [], gaps: gapItemsOf(sealed.batch.gaps, at) });
      // The outbox keeps (and saves) the batch from here: the pipeline lets it go.
      state.current = { ...state.current, counts: ackBatch(sealed.state, sealed.batch.id) };
    },
    [add, config.counts],
  );

  const deliver = useCallback(
    (outputs: DetectorOutputs, at: number, ms: number) => {
      if (!counting) return;
      const result = processFrame(state.current, asRawOutputs(outputs), { at }, config);
      state.current = result.state;
      if (result.zoneChanges.length > 0)
        add({ occupancy: occupancyUpdatesOf(result.zoneChanges, at) });
      setView((previous) => ({
        totals: result.totals,
        tracks: result.tracks,
        occupied: result.state.zones.zones
          .filter((zone) => zone.occupied)
          .map((zone) => zone.tableId),
        avgMs: averageMs(previous.avgMs, ms),
        running: true,
      }));
      seal(at, false);
    },
    [add, config, counting, seal],
  );

  useEffect(() => {
    const now = Date.now();
    state.current = counting
      ? resumePipeline(state.current, now)
      : pausePipeline(state.current, now);
  }, [counting]);

  useEffect(() => {
    const timer = setInterval(() => seal(Date.now(), false), SEAL_CHECK_MS);
    return () => clearInterval(timer);
  }, [seal]);

  // The last counts go to the outbox when the screen closes.
  const latestSeal = useRef(seal);
  latestSeal.current = seal;
  useEffect(() => () => latestSeal.current(Date.now(), true), []);

  return { view, deliver };
}
