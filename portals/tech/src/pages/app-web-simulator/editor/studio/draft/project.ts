import type { Timeline, VideoProps } from '../../../composition/timeline';
import type { ProjectAsset, ProjectRecording, VideoProject } from '../../queries';
import type { Media } from '../edits';

/** What the project holds besides its timeline. */
export interface ProjectMedia {
  recordings: ProjectRecording[];
  assets: ProjectAsset[];
}

/** The server only ever stores a valid timeline; this is for a document that did not arrive whole. */
export function readTimeline(json: string): Timeline | null {
  try {
    return JSON.parse(json) as Timeline;
  } catch {
    return null;
  }
}

export const mediaOf = (project: Pick<VideoProject, 'recordings' | 'assets'>): ProjectMedia => ({ recordings: project.recordings, assets: project.assets });

/** How long each recording and sound is. */
export const lengthsOf = ({ recordings, assets }: ProjectMedia): Media => ({
  recordings: new Map(recordings.map((entry) => [entry.id, entry.duration_ms])),
  assets: new Map(assets.map((entry) => [entry.id, entry.duration_ms])),
});

/** What the composition is given: in the editor's player exactly what a render is given. */
export const videoProps = (timeline: Timeline, { recordings, assets }: ProjectMedia): VideoProps => ({
  timeline,
  recordings: recordings.map(({ id, url, width, height, interactions }) => ({ id, url, width, height, interactions })),
  assets: assets.map(({ id, kind, url }) => ({ id, kind, url })),
});
