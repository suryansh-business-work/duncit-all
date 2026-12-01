import type { Timeline } from '../../composition/timeline';

type Captions = Pick<Timeline['captions'], 'enabled' | 'language' | 'cues'>;

const NONE: Captions = { enabled: false, language: '', cues: [] };

/** The captions of a saved timeline. A timeline that cannot be read has none, and the page stays up. */
export function captionsOf(timelineJson: string): Captions {
  try {
    const timeline = JSON.parse(timelineJson) as Partial<Timeline> | null;
    return timeline?.captions ?? NONE;
  } catch {
    return NONE;
  }
}
