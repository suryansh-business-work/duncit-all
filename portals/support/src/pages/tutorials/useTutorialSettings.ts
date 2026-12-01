import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { VideoRules } from '@duncit/media-picker';
import { TUTORIAL_SETTINGS, type TutorialSettingsData } from './queries';

/** The Learnings settings, and the same limits in the shape the upload dialog takes. */
export function useTutorialSettings() {
  const { data, loading, error, refetch } = useQuery<TutorialSettingsData>(TUTORIAL_SETTINGS, {
    fetchPolicy: 'cache-and-network',
  });
  const settings = data?.tutorialSettings ?? null;
  const videoRules = useMemo<VideoRules | undefined>(
    () =>
      settings
        ? {
            maxMb: settings.effective_max_video_mb,
            formats: settings.allowed_video_formats,
            minSeconds: settings.min_duration_sec,
            maxSeconds: settings.max_duration_sec,
            vertical: settings.require_vertical,
          }
        : undefined,
    [settings],
  );
  return { settings, videoRules, loading, error, refetch };
}
