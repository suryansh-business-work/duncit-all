import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { ASPECT_LABEL, PLATFORM_LABEL } from '../../pages/video-generation/copy';
import { valuesOf } from '../../pages/reels/editor/labels';
import type { VideoProject } from '../../pages/video-generation/queries';

/** The server's own limits (server/src/modules/ai/videoGen/plan.sanitize.ts, project.service.ts). */
export const BRIEF_LIMITS = { name: 80, ideaMin: 10, idea: 2000, audience: 300, tone: 120, ctaLabel: 60, ctaUrl: 500, minLength: 6, maxLength: 90 } as const;

/** Nothing, or a whole https address. Read as a URL, so the scheme really is the scheme. */
export function isHttpsLink(value: string): boolean {
  if (value === '') return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export const buildVideoBriefSchema = (t: Translate) =>
  z.object({
    name: z.string().trim().min(1, t('marketing.videoGen.brief.nameRequired')).max(BRIEF_LIMITS.name, t('marketing.videoGen.brief.nameMax')),
    idea: z.string().trim().min(BRIEF_LIMITS.ideaMin, t('marketing.videoGen.brief.ideaMin')).max(BRIEF_LIMITS.idea, t('marketing.videoGen.brief.ideaMax')),
    audience: z.string().trim().max(BRIEF_LIMITS.audience),
    platform: z.enum(valuesOf(PLATFORM_LABEL)),
    aspect: z.enum(valuesOf(ASPECT_LABEL)),
    length_s: z.coerce
      .number({ error: t('marketing.videoGen.brief.lengthRange') })
      .int(t('marketing.videoGen.brief.lengthRange'))
      .min(BRIEF_LIMITS.minLength, t('marketing.videoGen.brief.lengthRange'))
      .max(BRIEF_LIMITS.maxLength, t('marketing.videoGen.brief.lengthRange')),
    tone: z.string().trim().max(BRIEF_LIMITS.tone),
    cta_label: z.string().trim().max(BRIEF_LIMITS.ctaLabel),
    cta_url: z.string().trim().max(BRIEF_LIMITS.ctaUrl).refine(isHttpsLink, t('marketing.videoGen.brief.linkInvalid')),
  });

export type VideoBriefFormValues = z.output<ReturnType<typeof buildVideoBriefSchema>>;

export const videoBriefInitialValues: VideoBriefFormValues = {
  name: '',
  idea: '',
  audience: '',
  platform: 'REELS',
  aspect: 'PORTRAIT',
  length_s: 24,
  tone: '',
  cta_label: '',
  cta_url: '',
};

/** The brief of a video that already exists, as the form edits it. */
export function briefOf(project: VideoProject): VideoBriefFormValues {
  const { name, idea, audience, platform, aspect, length_s, tone, cta_label, cta_url } = project;
  return { name, idea, audience, platform, aspect, length_s, tone, cta_label, cta_url };
}

export interface VideoBriefFormProps {
  open: boolean;
  /** Present when changing a brief: the dialog opens on it and says Save. */
  initialValues?: VideoBriefFormValues;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: VideoBriefFormValues) => void;
}
