import { z } from 'zod';
import { popupCtaProblem, popupImageProblem } from '@modules/engagement/appPopup/appPopup.validator';
import { notificationTextProblem } from '@modules/engagement/notification/notification.validator';
import { OFFICIAL_STATUS_MEDIA_TYPES } from '@modules/engagement/officialStatus/officialStatus.model';
import { officialStatusContentSchema } from '@modules/engagement/officialStatus/officialStatus.validator';
import { validateMediaUrl } from '@utils/media';
import { isPathOrWebLink } from '@utils/url';
import { bad, flag, line } from '../campaign.input';
import { APP_LIMITS } from '../campaign.limits';
import { tagLink } from '../campaignUtm';
import type { AppChannel } from '../campaign.types';
import type { AppCampaignDoc, AppContent, AppLink, NotificationContent, PopupContent, StatusContent } from './appCampaign.model';

/**
 * What an app campaign says. A draft may be half-written; what is missing is
 * asked for when it is launched, by the same rules a notification, a popup or a
 * status made on its own is held to.
 */

type Written<T> = { [K in keyof T]?: T[K] | null };

export interface ContentInput {
  notification?: Written<NotificationContent> | null;
  popup?: Written<PopupContent> | null;
  status?: Written<StatusContent> | null;
}

const schemas = {
  NOTIFICATION: z.object({
    title: line(APP_LIMITS.titleMax),
    body: line(APP_LIMITS.bodyMax),
    image_url: line(APP_LIMITS.urlMax),
    link_url: line(APP_LIMITS.urlMax),
    silent: flag(false),
  }),
  POPUP: z.object({
    image_url: line(APP_LIMITS.urlMax),
    cta_label: line(APP_LIMITS.ctaLabelMax),
    cta_url: line(APP_LIMITS.ctaUrlMax),
    close_button_enabled: flag(true),
  }),
  STATUS: z.object({
    media_url: line(APP_LIMITS.urlMax),
    media_type: z.enum(OFFICIAL_STATUS_MEDIA_TYPES).nullish().transform((value) => value ?? 'IMAGE'),
    caption: line(APP_LIMITS.captionMax),
    link_url: line(APP_LIMITS.urlMax),
  }),
};

/** The first thing wrong with what was typed, said about its field. */
export function parse<T>(schema: z.ZodType<T>, value: unknown, at = ''): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const { path, message } = parsed.error.issues[0];
  const field = [at, ...path].filter(Boolean).join('.');
  throw bad(`${field}: ${message}`, field);
}

export const notificationOf = (input: ContentInput['notification']): NotificationContent => parse(schemas.NOTIFICATION, input ?? {}, 'notification');

/** What was written for this channel; anything typed for another is left behind. */
export function contentOf(channel: AppChannel, input: ContentInput): AppContent {
  const none: AppContent = { notification: null, popup: null, status: null };
  if (channel === 'NOTIFICATION') return { ...none, notification: notificationOf(input.notification) };
  if (channel === 'POPUP') return { ...none, popup: parse(schemas.POPUP, input.popup ?? {}, 'popup') };
  return { ...none, status: parse(schemas.STATUS, input.status ?? {}, 'status') };
}

type Says = Pick<AppCampaignDoc, 'channel' | 'content'>;

interface Problem {
  field: string;
  message: string;
}

const refuse = (problem: Problem | null, at: string): void => {
  if (problem) throw bad(problem.message, `${at}.${problem.field}`);
};

/** A picked file, as every surface that stores one checks it. */
function assertMedia(url: string, field: string): void {
  try {
    validateMediaUrl(url, field);
  } catch (error) {
    throw bad((error as Error).message, field);
  }
}

/** Enough to be worth sending: what the console has always asked of one. */
function shortProblem({ title, body }: NotificationContent): Problem | null {
  if (title.length < APP_LIMITS.titleMin) return { field: 'title', message: `Write a title of at least ${APP_LIMITS.titleMin} characters` };
  if (body.length < APP_LIMITS.bodyMin) return { field: 'body', message: `Write a message of at least ${APP_LIMITS.bodyMin} characters` };
  return null;
}

export function assertNotification(content: NotificationContent | null): void {
  const notification = content ?? notificationOf(null);
  refuse(notificationTextProblem(notification) ?? shortProblem(notification), 'notification');
  if (notification.image_url) assertMedia(notification.image_url, 'notification.image_url');
  if (notification.link_url && !isPathOrWebLink(notification.link_url)) {
    throw bad('A link must be an app path such as /earn or a web address (https://…)', 'notification.link_url');
  }
}

function assertPopup(content: PopupContent | null): void {
  const { image_url, cta_label, cta_url } = content ?? { image_url: '', cta_label: '', cta_url: '' };
  refuse(popupImageProblem(image_url), 'popup');
  assertMedia(image_url, 'popup.image_url');
  refuse(popupCtaProblem({ cta_label, cta_url }), 'popup');
  if (cta_label && !cta_url) throw bad('A button needs a link to open', 'popup.cta_url');
}

function assertStatus(content: StatusContent | null): void {
  const parsed = officialStatusContentSchema.safeParse(content ?? {});
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    throw bad(message, `status.${String(path[0])}`);
  }
  assertMedia(parsed.data.media_url, 'status.media_url');
}

/** What is still missing before a campaign can go out. */
export function assertSays({ channel, content }: Says): void {
  if (channel === 'NOTIFICATION') assertNotification(content.notification);
  else if (channel === 'POPUP') assertPopup(content.popup);
  else assertStatus(content.status);
}

/** What a campaign of this kind says. One with nothing to say cannot go out. */
export function said<K extends keyof AppContent>({ content }: Pick<AppCampaignDoc, 'content'>, kind: K): NonNullable<AppContent[K]> {
  const own = content[kind];
  if (!own) throw new Error('It has nothing to show');
  return own;
}

/** The one link an app campaign has, as it was typed. '' when it has none. */
export function linkTyped({ channel, content }: Says): string {
  if (channel === 'NOTIFICATION') return content.notification?.link_url ?? '';
  return (channel === 'POPUP' ? content.popup?.cta_url : content.status?.link_url) ?? '';
}

/** That link as members are given it: one to a Duncit page carries the campaign's tags, an app path stays the path the apps know. */
export async function linksOf(doc: Says & Pick<AppCampaignDoc, 'utm'>): Promise<AppLink[]> {
  const typed = linkTyped(doc);
  return typed ? [{ url: await tagLink(typed, doc.utm), kind: doc.channel === 'POPUP' ? 'CTA' : 'LINK' }] : [];
}
