import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { VideoScene } from '../../pages/video-generation/queries';

/** The server's own limits (server/src/modules/ai/videoGen/plan.sanitize.ts). */
export const SCENE_LIMITS = { scenes: 12, prompt: 900, text: 90, minSeconds: 2, maxSeconds: 8 } as const;

const sceneSchema = (t: Translate) =>
  z.object({
    id: z.string(),
    title: z.string(),
    visual_prompt: z.string().trim().min(1, t('marketing.videoGen.think.promptRequired')).max(SCENE_LIMITS.prompt, t('marketing.videoGen.think.promptMax')),
    negative_prompt: z.string().trim().max(SCENE_LIMITS.prompt, t('marketing.videoGen.think.promptMax')),
    on_screen_text: z.string().trim().max(SCENE_LIMITS.text, t('marketing.videoGen.think.textMax')),
    seconds: z.coerce
      .number({ error: t('marketing.videoGen.think.secondsRange') })
      .min(SCENE_LIMITS.minSeconds, t('marketing.videoGen.think.secondsRange'))
      .max(SCENE_LIMITS.maxSeconds, t('marketing.videoGen.think.secondsRange')),
  });

export const buildVideoScenesSchema = (t: Translate) => z.object({ scenes: z.array(sceneSchema(t)).min(1).max(SCENE_LIMITS.scenes) });

export type VideoScenesFormValues = z.output<ReturnType<typeof buildVideoScenesSchema>>;

/** A scene nothing has been written in yet. */
export const newScene = (): VideoScene => ({
  id: globalThis.crypto.randomUUID().slice(0, 8),
  title: '',
  visual_prompt: '',
  negative_prompt: '',
  on_screen_text: '',
  seconds: 4,
});

/** The scenes as the form and the server take them: without what Apollo adds. */
export const sceneValues = (scenes: readonly VideoScene[]): VideoScene[] =>
  scenes.map(({ id, title, visual_prompt, negative_prompt, on_screen_text, seconds }) => ({ id, title, visual_prompt, negative_prompt, on_screen_text, seconds }));

export interface VideoScenesFormProps {
  scenes: readonly VideoScene[];
  submitting: boolean;
  onSubmit: (scenes: VideoScene[]) => void;
}
