import { z } from 'zod';
import type { CampaignDevice } from '../../../queries';
import type { T } from '../../../labels';
import { asCopy, scheduleProblem } from '../../../wizard/schema';
import { APP_LIMITS, isUploaded } from '../../app-rules';
import type { AppCampaignInput, NotificationContent, NotificationSource } from '../../queries';
import { appInput, appShape, blankApp, linkField, storedApp, textField, type AppCampaignValues } from '../../wizard/app-schema';

export interface NotificationCampaignValues extends AppCampaignValues, NotificationContent {}

/** The text fields of a notification, in the order they stand. */
export const SAYS = ['title', 'body', 'image_url', 'link_url'] as const;

/** A notification that can be sent. A draft is held to less: its name, who it is for, and that what is written of it is right. */
export const notificationCampaignSchema = (t: T) =>
  z
    .object({
      ...appShape(t),
      title: textField(t, APP_LIMITS.titleMax, APP_LIMITS.titleMin),
      body: textField(t, APP_LIMITS.bodyMax, APP_LIMITS.bodyMin),
      image_url: textField(t, APP_LIMITS.urlMax).refine((url) => !url || isUploaded(url), t('marketing.status.mediaInvalid')),
      link_url: linkField(t, APP_LIMITS.urlMax),
      silent: z.boolean(),
    })
    .superRefine((values, context) => {
      const schedule = scheduleProblem(t, values, Date.now());
      if (schedule) context.addIssue({ code: 'custom', path: ['at'], message: schedule });
    });

const NOTHING: NotificationContent = { title: '', body: '', image_url: '', link_url: '', silent: false };

export const blankNotificationCampaign = (devices: readonly CampaignDevice[]): NotificationCampaignValues => ({ ...blankApp(devices), ...NOTHING });

/** A stored campaign, as the form opens it. */
export function fromNotificationCampaign(_t: T, source: NotificationSource): NotificationCampaignValues {
  const { app } = source;
  const { title, body, image_url, link_url, silent } = app?.notification ?? NOTHING;
  const blank = { ...blankNotificationCampaign([]), title, body, image_url, link_url, silent, ignore_quiet: app?.ignore_quiet ?? false };
  return storedApp(blank, source);
}

export const copyOfNotificationCampaign = (t: T, source: NotificationSource): NotificationCampaignValues => asCopy(t, fromNotificationCampaign(t, source));

/** What it says, as it is sent and as a test of it is. */
export const toNotification = ({ title, body, image_url, link_url, silent }: NotificationContent): NotificationContent => ({
  title: title.trim(),
  body: body.trim(),
  image_url: image_url.trim(),
  link_url: link_url.trim(),
  silent,
});

export function toDraftInput(values: NotificationCampaignValues, id: string | undefined): AppCampaignInput | null {
  const input = appInput('NOTIFICATION', values, id);
  return input && { ...input, notification: toNotification(values) };
}
