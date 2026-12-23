import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { captionState, type CaptionChoice, type CaptionState } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import { LEARNING_LOGGER } from './learning';
import { PARTNER_LEARNING_CAPTIONS, type PartnerLearningCaptionsData } from './queries';

const NO_TRACKS: PartnerLearningCaptionsData['videoCaptions'] = [];

/**
 * One Learning's subtitles: its ready tracks, the one chosen (the partner's
 * pick, else the one in their language, else none) and the line at `position`
 * seconds. The same rules mWeb and the app use (@duncit/utils captionState).
 */
export function useLearningCaptions(id: string, position: number, preferred: CaptionChoice | null): CaptionState {
  const { locale } = useTranslation();
  const { data, error } = useQuery<PartnerLearningCaptionsData>(PARTNER_LEARNING_CAPTIONS, {
    variables: { owner_id: id },
    fetchPolicy: 'cache-first',
  });

  useEffect(() => {
    // Subtitles are an extra: without them the video still plays, so this is logged, not shown.
    if (error) LEARNING_LOGGER.warn('LearningPage', 'captions', { message: error.message });
  }, [error]);

  return captionState(data?.videoCaptions ?? NO_TRACKS, preferred, locale, position * 1000);
}
