import { appPageMessages, makeAppPageSchema, type AppPageValues, type Translate } from '@duncit/forms/schemas';
import type { AppPageInput } from '@duncit/gql-types';
import type { AppPageRow } from '../../queries';

export type { AppPageValues };

/** The shared Details rules (@duncit/forms/schemas), worded in the console's language. */
export const appPageSchema = (t: Translate) => makeAppPageSchema(appPageMessages(t));

export const toAppPageValues = (page: AppPageRow): AppPageValues => ({
  tagline: page.tagline,
  about: page.about,
  highlights: page.highlights,
  screenshots: page.screenshots,
  promo_video_url: page.promo_video_url,
  promo_thumbnail_url: page.promo_thumbnail_url,
  promo_duration_sec: page.promo_duration_sec,
  promo_language: page.promo_language,
  is_published: page.is_published,
});

/** Every field is sent: the form holds the whole page. */
export const toAppPageInput = (values: AppPageValues): AppPageInput => ({ ...values });

/** A list field's error: the list as a whole (too many), or the first item that is wrong. */
export type ListError = { message?: string; [index: number]: { message?: string } | undefined } | undefined;

export const listMessage = (error: ListError): string | undefined => {
  if (error?.message) return error.message;
  return Object.values(error ?? {}).find((item): item is { message: string } => typeof item === 'object' && !!item?.message)?.message;
};
