import { z } from 'zod';
import { isVideoUrl } from '@duncit/utils';

import { hasImageLine } from '@/components/create-pod/create-pod.form';
import type { PodProductRequest } from '@/components/create-pod/create-pod.types';
import { CategoryMediaType, PodMode } from '@/generated/graphql/graphql';
import type { Translate } from '@/i18n/fallback';

/**
 * What a Club Admin writes for an Auto Pod: the pod itself and nothing a partner
 * brings later. No venue, host, date, price or spots — the venue that enrols
 * supplies the slot and the host sets the price and the spots when they assign
 * themselves. The category is the club's, so it is never asked either.
 */
export interface AutoPodFormValues {
  pod_title: string;
  pod_description: string;
  pod_mode: 'PHYSICAL' | 'VIRTUAL';
  media_text: string;
  pod_info: string;
  pod_hashtag: string[];
  reel_url: string;
  what_this_pod_offers: string[];
  available_perks: string[];
  product_requests: PodProductRequest[];
}

export const blankAutoPodForm: AutoPodFormValues = {
  pod_title: '',
  pod_description: '',
  pod_mode: 'PHYSICAL',
  media_text: '',
  pod_info: '',
  pod_hashtag: [],
  reel_url: '',
  what_this_pod_offers: [],
  available_perks: [],
  product_requests: [],
};

const chipList = z.array(z.string().trim().min(1).max(40)).max(20);

/**
 * The template's rules — the same ones `@duncit/pod-form`'s Auto Pod mode applies
 * on mWeb and in the Partners console (and the server's `validateTemplate`), with
 * the same messages: a title and a description, at least one cover image, and no
 * products on a virtual pod.
 */
export function makeAutoPodSchema(t: Translate) {
  return z
    .object({
      pod_title: z
        .string()
        .trim()
        .min(1, t('podForm.validation.titleRequired'))
        .min(3, t('podForm.validation.titleShort'))
        .max(120),
      pod_description: z
        .string()
        .trim()
        .min(1, t('podForm.validation.descriptionRequired'))
        .min(10, t('podForm.validation.descriptionShort')),
      pod_mode: z.enum(['PHYSICAL', 'VIRTUAL']),
      media_text: z.string(),
      pod_info: z.string().max(2000),
      pod_hashtag: z.array(z.string()).max(30),
      reel_url: z.string().trim().max(1000),
      what_this_pod_offers: chipList,
      available_perks: chipList,
      product_requests: z
        .array(z.object({ product_id: z.string().min(1), quantity: z.number().min(1).max(10000) }))
        .max(20),
    })
    .superRefine((values, ctx) => {
      if (!hasImageLine(values.media_text)) {
        ctx.addIssue({
          code: 'custom',
          path: ['media_text'],
          message: t('podForm.autoPod.mediaRequired'),
        });
      }
      if (values.pod_mode === 'VIRTUAL' && values.product_requests.length > 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['product_requests'],
          message: t('podForm.validation.virtualNoProducts'),
        });
      }
    });
}

const mediaLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** The server's CreateAutoPodInput — the twin of `@duncit/pod-form`'s
 * `buildAutoPodInput`. The sub-category is the club's own. */
export function buildAutoPodInput(values: AutoPodFormValues, subCategoryId: string) {
  const virtual = values.pod_mode === 'VIRTUAL';
  return {
    pod_title: values.pod_title.trim(),
    pod_description: values.pod_description,
    sub_category_id: subCategoryId,
    pod_mode: virtual ? PodMode.Virtual : PodMode.Physical,
    pod_images_and_videos: mediaLines(values.media_text).map((url) => ({
      url,
      type: isVideoUrl(url) ? CategoryMediaType.Video : CategoryMediaType.Image,
    })),
    pod_info: values.pod_info,
    // A tag typed as "#run" is stored as "run", as the pod editor stores it.
    pod_hashtag: values.pod_hashtag.map((tag) => (tag.startsWith('#') ? tag.slice(1) : tag)),
    reel_url: values.reel_url.trim() || null,
    what_this_pod_offers: values.what_this_pod_offers,
    available_perks: values.available_perks,
    product_requests: virtual ? [] : values.product_requests,
  };
}
