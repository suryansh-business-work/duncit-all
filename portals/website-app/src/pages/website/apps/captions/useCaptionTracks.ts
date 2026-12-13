import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useTutorialTranslation } from '@duncit/tutorial-form';
import { CAPTION_LANGUAGES, type CaptionLanguage } from '@duncit/utils';
import { VIDEO_CAPTIONS, type CaptionOwner, type CaptionTrack, type VideoCaptionsData } from '../queries';

const LANGUAGE_KEYS = {
  en: 'support.tutorials.languageEnglish',
  hi: 'support.tutorials.languageHindi',
} as const satisfies Record<CaptionLanguage, string>;

/** A language's name in the console's words (the Learning editor's copy). */
export function useLanguageLabel() {
  const { t } = useTutorialTranslation();
  return useCallback((language: CaptionLanguage) => t(LANGUAGE_KEYS[language]), [t]);
}

/** One video's English and Hindi tracks, each null until one exists. */
export function useCaptionTracks(owner: Pick<CaptionOwner, 'kind' | 'id'> | null) {
  const { data, loading, error, refetch } = useQuery<VideoCaptionsData>(VIDEO_CAPTIONS, {
    variables: { owner_kind: owner?.kind, owner_id: owner?.id },
    skip: !owner,
    fetchPolicy: 'cache-and-network',
  });
  const tracks = useMemo(() => {
    const byLanguage = new Map((data?.videoCaptions ?? []).map((track) => [track.language, track]));
    return CAPTION_LANGUAGES.map((language) => ({ language, track: byLanguage.get(language) ?? null }));
  }, [data]);
  return { tracks, loading: loading && !data, error: data ? undefined : error, refetch };
}

export type CaptionTrackSlot = { language: CaptionLanguage; track: CaptionTrack | null };
