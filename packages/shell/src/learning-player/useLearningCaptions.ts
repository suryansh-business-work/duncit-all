import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { captionState, type CaptionChoice, type CaptionCue, type CaptionState } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER } from './learning';
import { LEARNING_CAPTIONS, type LearningCaptionsData } from './queries';

const NO_TRACKS: LearningCaptionsData['videoCaptions'] = [];
const NO_CUES: CaptionCue[] = [];

/** The subtitle state, plus every line of the chosen track (the transcript panel's rows). */
export interface LearningCaptionsState extends CaptionState {
  cues: readonly CaptionCue[];
  /** Every ready track, for the download menu. */
  tracks: LearningCaptionsData['videoCaptions'];
}

/**
 * One Learning's subtitles: its ready tracks, the one chosen (the viewer's
 * pick, else the one in their language, else none) and the line at `position`
 * seconds. The same rules mWeb and the app use (@duncit/utils captionState).
 */
export function useLearningCaptions(id: string, position: number, preferred: CaptionChoice | null): LearningCaptionsState {
  const { locale } = useTranslation();
  const { data, error } = useQuery<LearningCaptionsData>(LEARNING_CAPTIONS, {
    variables: { owner_id: id },
    fetchPolicy: 'cache-first',
  });

  useEffect(() => {
    // Subtitles are an extra: without them the video still plays, so this is logged, not shown.
    if (error) LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'captions', { message: error.message });
  }, [error]);

  const tracks = data?.videoCaptions ?? NO_TRACKS;
  const state = captionState(tracks, preferred, locale, position * 1000);
  return { ...state, tracks, cues: tracks.find((track) => track.language === state.choice)?.cues ?? NO_CUES };
}
