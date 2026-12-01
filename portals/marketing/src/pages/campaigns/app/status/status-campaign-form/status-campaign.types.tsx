import { z } from 'zod';
import type { CampaignDevice } from '../../../queries';
import type { T } from '../../../labels';
import { scheduleProblem } from '../../../wizard/schema';
import { APP_LIMITS, isStatusLink, isUploaded } from '../../app-rules';
import type { AppCampaignInput, StatusContent, StatusSource } from '../../queries';
import { appInput, blankApp, endInput, endProblem, NO_END, shownCopy, shownShape, storedApp, storedEnd, textField, type ShownValues } from '../../wizard/app-schema';

export interface StatusCampaignValues extends ShownValues, StatusContent {}

/** The text fields of a status, in the order they stand. */
export const SAYS = ['media_url', 'caption', 'link_url'] as const;

/** A status that can be shown. A draft is held to less: its name, who it is for, and that what is written of it is right. */
export const statusCampaignSchema = (t: T) =>
  z
    .object({
      ...shownShape(t),
      media_url: textField(t, APP_LIMITS.urlMax)
        .min(1, t('marketing.status.mediaRequired'))
        .refine((url) => !url || isUploaded(url), t('marketing.status.mediaInvalid')),
      media_type: z.enum(['IMAGE', 'VIDEO']),
      caption: textField(t, APP_LIMITS.captionMax),
      link_url: textField(t, APP_LIMITS.urlMax).refine((link) => !link || isStatusLink(link), t('marketing.status.linkInvalid')),
    })
    .superRefine((values, context) => {
      const schedule = scheduleProblem(t, values, Date.now());
      if (schedule) context.addIssue({ code: 'custom', path: ['at'], message: schedule });
      const end = endProblem(t, values, Date.now());
      if (end) context.addIssue({ code: 'custom', path: ['ends_at'], message: end });
    });

const NOTHING: StatusContent = { media_url: '', media_type: 'IMAGE', caption: '', link_url: '' };

export const blankStatusCampaign = (devices: readonly CampaignDevice[]): StatusCampaignValues => ({ ...blankApp(devices), ...NO_END, ...NOTHING });

/** A stored campaign, as the form opens it. */
export function fromStatusCampaign(_t: T, source: StatusSource): StatusCampaignValues {
  const { media_url, media_type, caption, link_url } = source.app?.status ?? NOTHING;
  return storedApp({ ...blankStatusCampaign([]), media_url, media_type, caption, link_url, ...storedEnd(source.app) }, source);
}

export const copyOfStatusCampaign = (t: T, source: StatusSource): StatusCampaignValues => shownCopy(t, fromStatusCampaign(t, source));

export function toDraftInput(values: StatusCampaignValues, id: string | undefined): AppCampaignInput | null {
  const input = appInput('STATUS', values, id);
  if (!input) return null;
  const { media_url, media_type, caption, link_url } = values;
  return { ...input, ...endInput(values), status: { media_url: media_url.trim(), media_type, caption: caption.trim(), link_url: link_url.trim() } };
}
