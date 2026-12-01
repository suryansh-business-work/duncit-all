import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { VideoShare } from '../../pages/video-generation/queries';
import { isHttpsLink } from '../video-brief';

/** The server's own limits (server/src/modules/ai/videoGen/share.service.ts). */
export const SHARE_LIMITS = { title: 100, description: 500, ctaLabel: 60, ctaUrl: 500 } as const;

/** What a watch page says. */
export const buildVideoShareSchema = (t: Translate) =>
  z.object({
    title: z.string().trim().min(1, t('marketing.videoGen.final.titleRequired')).max(SHARE_LIMITS.title, t('marketing.videoGen.final.titleMax')),
    description: z.string().trim().max(SHARE_LIMITS.description, t('marketing.videoGen.final.descriptionMax')),
    cta_label: z.string().trim().max(SHARE_LIMITS.ctaLabel),
    cta_url: z.string().trim().max(SHARE_LIMITS.ctaUrl).refine(isHttpsLink, t('marketing.videoGen.brief.linkInvalid')),
  });

export type VideoShareFormValues = z.output<ReturnType<typeof buildVideoShareSchema>>;

export const shareValuesOf = ({ title, description, cta_label, cta_url }: VideoShare): VideoShareFormValues => ({ title, description, cta_label, cta_url });

export interface VideoShareFormProps {
  open: boolean;
  initialValues: VideoShareFormValues;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: VideoShareFormValues) => void;
}
