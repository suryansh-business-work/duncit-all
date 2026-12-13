import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { captionState, nextCaptionChoice, type CaptionChoice, type CaptionState } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { LEARNING_CAPTIONS, type LearningCaptionsData } from './queries';

interface Args {
  id: string;
  /** Only the video on screen asks for its subtitles; the answer stays cached for a swipe back. */
  active: boolean;
  /** Where the video is, in seconds. */
  position: number;
  preferred: CaptionChoice | null;
  onChoose: (choice: CaptionChoice) => void;
}

export interface LearningCaptions extends CaptionState {
  /** The CC button and the C key: the next track, then off. */
  cycle: () => void;
}

const NO_TRACKS: LearningCaptionsData['videoCaptions'] = [];

/** One learning's subtitles: its ready tracks, the one chosen and the line at the playhead. Native twin: useTutorialCaptions. */
export function useLearningCaptions({ id, active, position, preferred, onChoose }: Args): LearningCaptions {
  const { locale } = useTranslation();
  const { data, error } = useQuery<LearningCaptionsData>(LEARNING_CAPTIONS, { variables: { owner_id: id }, skip: !active, fetchPolicy: 'cache-first' });

  useEffect(() => {
    // Subtitles are an extra: without them the video still plays, so this is logged, not shown.
    if (error) logs.mWeb.warn('LearningsPage', 'captions', { error });
  }, [error]);

  const state = captionState(data?.videoCaptions ?? NO_TRACKS, preferred, locale, position * 1000);
  return { ...state, cycle: () => onChoose(nextCaptionChoice(state.available, state.choice)) };
}
