import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { TUTORIAL_LANGUAGE_LABEL_KEYS, TUTORIAL_LANGUAGES, type TutorialLanguageCode } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { mapLanguagePosition } from './learningTime';
import type { LearningPrefs } from './learningPrefs';
import { learningVariants, otherVariant, pickSource, pickVariant, readSourceEnvironment, sourceOptions, type LearningVariant } from './learningSource';
import type { LearningVideo } from './types';

interface Args {
  learning: LearningVideo;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The measured length of the recording that is loaded, 0 until it is known. */
  loadedDuration: number;
  keepPlace: (at?: number, playing?: boolean) => void;
  prefs: Pick<LearningPrefs, 'language' | 'quality'>;
  update: (patch: Partial<Pick<LearningPrefs, 'language' | 'quality'>>) => void;
  /** The language the page wants (its toggle or link); the viewer's own choice follows it. */
  language?: TutorialLanguageCode;
  onLanguageChange?: (language: TutorialLanguageCode) => void;
  say: (text: string) => void;
}

const timelineOf = (variant: LearningVariant, measured: number) => ({
  duration: variant.duration_sec > 0 ? variant.duration_sec : measured,
  chapters: variant.chapters,
  sameTimeline: variant.sameTimeline,
});

/**
 * Which recording and which file the video plays. A new source (the other
 * language, another quality) is told to `keepPlace` in the same render, before
 * the browser swaps the file and forgets the playhead: another language carries
 * on at the same chapter and fraction, another quality at the same second.
 */
export function useLearningSource({ learning, videoRef, loadedDuration, keepPlace, prefs, update, language, onLanguageChange, say }: Args) {
  const { t, locale } = useTranslation();
  const variants = useMemo(() => learningVariants(learning), [learning]);
  const [chosen, setChosen] = useState<TutorialLanguageCode | null>(language ?? null);
  const [environment] = useState(() => readSourceEnvironment(videoRef.current?.clientHeight || 480));
  const variant = pickVariant(variants, [chosen, language, prefs.language, locale]);
  const sources = useMemo(() => sourceOptions(variant, variant.id === learning.id ? (learning.size_bytes ?? 0) : 0), [variant, learning]);
  const source = pickSource(sources, prefs.quality, environment);
  const other = otherVariant(variants, variant.language);
  // The file a switch would play, fetched ahead unless the viewer asked their browser to save data.
  const alternate = other && !environment.saveData ? pickSource(sourceOptions(other), prefs.quality, environment).option.url : undefined;

  useEffect(() => {
    if (language) setChosen(language);
  }, [language]);

  const loaded = useRef({ url: source.option.url, variant });
  if (loaded.current.url !== source.option.url) {
    const from = loaded.current.variant;
    const sameRecording = from.id === variant.id && from.language === variant.language;
    const at = sameRecording
      ? undefined
      : mapLanguagePosition(videoRef.current?.currentTime ?? 0, timelineOf(from, loadedDuration), timelineOf(variant, 0));
    keepPlace(at);
    loaded.current = { url: source.option.url, variant };
  }

  const chooseLanguage = (code: TutorialLanguageCode) => {
    if (code === variant.language || !variants.some((candidate) => candidate.language === code)) return;
    setChosen(code);
    update({ language: code });
    onLanguageChange?.(code);
    say(t('learning.player.languageSwitched', { vars: { language: t(TUTORIAL_LANGUAGE_LABEL_KEYS[code]) } }));
  };

  const toggleLanguage = () => {
    if (other) {
      chooseLanguage(other.language);
      return;
    }
    const missing = TUTORIAL_LANGUAGES.filter((code) => code !== variant.language).map((code) => t(TUTORIAL_LANGUAGE_LABEL_KEYS[code]));
    say(t('learning.player.languageUnavailable', { vars: { language: missing.join(', ') } }));
  };

  return { variants, variant, sources, source, alternate, chooseLanguage, toggleLanguage, chooseQuality: (quality: string) => update({ quality }) };
}
