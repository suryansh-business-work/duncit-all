import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { OPEN_STATUSES } from '../copy';
import { VIDEO_ESTIMATE, VIDEO_JOBS, type VideoEstimate, type VideoJob, type VideoModel, type VideoQuality } from '../queries';

/** How often clips are read while one is still going. */
export const CLIPS_POLL_MS = 2000;

const EMPTY: VideoJob[] = [];

/** A video's clips, read again while any of them can still change. */
export function useClips(projectId: string) {
  const [active, setActive] = useState(false);
  const { data, loading, error } = useQuery<{ videoGenJobs: VideoJob[] }>(VIDEO_JOBS, {
    variables: { project_id: projectId },
    fetchPolicy: 'cache-and-network',
    pollInterval: active ? CLIPS_POLL_MS : 0,
  });
  const jobs = data?.videoGenJobs ?? EMPTY;
  useEffect(() => setActive(jobs.some((job) => OPEN_STATUSES.has(job.status))), [jobs]);
  return { jobs, loading: loading && !data, error: data ? undefined : error };
}

/** The model the clips are generated with: the one chosen, else the best installed one. */
export function useModelChoice(models: readonly VideoModel[]) {
  const [chosen, setChosen] = useState('');
  const usable = useMemo(() => models.filter((model) => model.enabled && model.fits && model.installed), [models]);
  const model = usable.find((item) => item.key === chosen) ?? usable.find((item) => item.recommended) ?? usable[0] ?? null;
  return { usable, model, choose: setChosen };
}

/** How each scene would be rendered, and how long it all takes; null when that is not known. */
export function useEstimates(projectId: string, quality: VideoQuality, model: VideoModel | null) {
  const { data } = useQuery<{ videoGenEstimate: VideoEstimate[] }>(VIDEO_ESTIMATE, {
    variables: { project_id: projectId, quality, profile_key: model?.key ?? '' },
    skip: model === null,
    fetchPolicy: 'cache-and-network',
  });
  const byScene = useMemo(() => new Map((data?.videoGenEstimate ?? []).map((item) => [item.scene_id, item])), [data]);
  return byScene;
}

/** The time for these scenes together, or null as soon as one of them is not known. */
export function totalTime(estimates: ReadonlyMap<string, VideoEstimate>, sceneIds: readonly string[]): number | null {
  let total = 0;
  for (const id of sceneIds) {
    const eta = estimates.get(id)?.eta_ms ?? null;
    if (eta === null) return null;
    total += eta;
  }
  return sceneIds.length > 0 ? total : null;
}
