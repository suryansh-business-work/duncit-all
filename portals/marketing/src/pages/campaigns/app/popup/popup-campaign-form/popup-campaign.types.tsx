import { z } from 'zod';
import type { CampaignDevice } from '../../../queries';
import type { T } from '../../../labels';
import { scheduleProblem } from '../../../wizard/schema';
import { APP_LIMITS, isUploaded } from '../../app-rules';
import type { AppCampaignInput, PopupContent, PopupSource } from '../../queries';
import { appInput, blankApp, endInput, endProblem, linkField, NO_END, shownCopy, shownShape, storedApp, storedEnd, textField, type ShownValues } from '../../wizard/app-schema';

export interface PopupCampaignValues extends ShownValues, PopupContent {}

/** The text fields of a popup, in the order they stand. */
export const SAYS = ['image_url', 'cta_label', 'cta_url'] as const;

/** A button needs both its halves: one with no words names nothing, and one with no link does nothing. */
function buttonProblem(t: T, { cta_label, cta_url }: Pick<PopupContent, 'cta_label' | 'cta_url'>): { path: ['cta_label' | 'cta_url']; message: string } | null {
  if (cta_url && !cta_label) return { path: ['cta_label'], message: t('marketing.appPopups.giveTheButtonALabel') };
  if (cta_label && !cta_url) return { path: ['cta_url'], message: t('marketing.appPopups.giveTheButtonALink') };
  return null;
}

/** A popup that can be shown. A draft is held to less: its name, who it is for, and that what is written of it is right. */
export const popupCampaignSchema = (t: T) =>
  z
    .object({
      ...shownShape(t),
      image_url: textField(t, APP_LIMITS.urlMax).refine(isUploaded, t('marketing.campaigns.popup.pictureRequired')),
      cta_label: textField(t, APP_LIMITS.ctaLabelMax),
      cta_url: linkField(t, APP_LIMITS.ctaUrlMax),
      close_button_enabled: z.boolean(),
    })
    .superRefine((values, context) => {
      const button = buttonProblem(t, values);
      if (button) context.addIssue({ code: 'custom', ...button });
      const schedule = scheduleProblem(t, values, Date.now());
      if (schedule) context.addIssue({ code: 'custom', path: ['at'], message: schedule });
      const end = endProblem(t, values, Date.now());
      if (end) context.addIssue({ code: 'custom', path: ['ends_at'], message: end });
    });

const NOTHING: PopupContent = { image_url: '', cta_label: '', cta_url: '', close_button_enabled: true };

export const blankPopupCampaign = (devices: readonly CampaignDevice[]): PopupCampaignValues => ({ ...blankApp(devices), ...NO_END, ...NOTHING });

/** A stored campaign, as the form opens it. */
export function fromPopupCampaign(_t: T, source: PopupSource): PopupCampaignValues {
  const { image_url, cta_label, cta_url, close_button_enabled } = source.app?.popup ?? NOTHING;
  return storedApp({ ...blankPopupCampaign([]), image_url, cta_label, cta_url, close_button_enabled, ...storedEnd(source.app) }, source);
}

export const copyOfPopupCampaign = (t: T, source: PopupSource): PopupCampaignValues => shownCopy(t, fromPopupCampaign(t, source));

export function toDraftInput(values: PopupCampaignValues, id: string | undefined): AppCampaignInput | null {
  const input = appInput('POPUP', values, id);
  if (!input) return null;
  const { image_url, cta_label, cta_url, close_button_enabled } = values;
  return { ...input, ...endInput(values), popup: { image_url: image_url.trim(), cta_label: cta_label.trim(), cta_url: cta_url.trim(), close_button_enabled } };
}
