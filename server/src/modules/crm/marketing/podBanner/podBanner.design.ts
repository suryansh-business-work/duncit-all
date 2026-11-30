import { z } from 'zod';
import { badField, invalidInput } from '../mediaAsset/mediaAsset.errors';
import { BANNER_LIMITS } from './podBanner.types';

/**
 * A CUSTOM banner's layout — exactly the format designPodBanner describes —
 * held to strict rules: every key known, every colour #RRGGBB, every number in
 * range for the canvas, at most 60 layers. A refusal lists each bad value by
 * its path ("design_json.layers.3.size: …") so an AI client can fix just that.
 */
const HEX = /^#[\da-f]{6}$/i;
const OBJECT_ID = /^[a-f\d]{24}$/i;

const color = z.string().regex(HEX, 'Use a colour like #1A2B3C.');
const opacity = z.number().min(0, 'Use 0 to 1.').max(1, 'Use 0 to 1.');
const font = z.enum(['display', 'serif', 'sans', 'sans_bold'], { error: 'Use display, serif, sans or sans_bold.' });
const assetId = z.string().regex(OBJECT_ID, 'Use the id of a Media Library image.');
const photoIndex = z.number().int().min(0).max(BANNER_LIMITS.pod_photos - 1);
const size = z.number().min(12, 'Use 12 to 300.').max(300, 'Use 12 to 300.');
const radius = z.number().min(0).max(1000);
const words = z.string().trim().min(1, 'Write the words.').max(BANNER_LIMITS.text, `At most ${BANNER_LIMITS.text} characters.`);

export const IMAGE_SOURCES = ['asset', 'pod_photo', 'brand_logo', 'venue_logo', 'host_logo', 'qr'] as const;
export type ImageLayerSource = (typeof IMAGE_SOURCES)[number];

export function designSchema({ width: W, height: H }: { width: number; height: number }) {
  const x = z.number().min(-W).max(2 * W);
  const y = z.number().min(-H).max(2 * H);
  const w = z.number().positive('Must be more than 0.').max(2 * W);
  const h = z.number().positive('Must be more than 0.').max(2 * H);

  const text = z
    .strictObject({
      type: z.literal('text'),
      text: words,
      x,
      y,
      width: w,
      font,
      size,
      min_size: size.optional(),
      max_lines: z.number().int().min(1).max(12).default(3),
      color,
      align: z.enum(['left', 'center']).optional(),
      upper: z.boolean().optional(),
      leading: z.number().min(0.8).max(2.5).optional(),
    })
    .refine((layer) => layer.min_size === undefined || layer.min_size <= layer.size, { path: ['min_size'], message: 'min_size cannot be larger than size.' });

  const image = z
    .strictObject({
      type: z.literal('image'),
      source: z.enum(IMAGE_SOURCES, { error: 'Use asset, pod_photo, brand_logo, venue_logo, host_logo or qr.' }),
      asset_id: assetId.optional(),
      index: photoIndex.optional(),
      x,
      y,
      w,
      h,
      fit: z.enum(['cover', 'contain']).optional(),
      shape: z.enum(['rect', 'round', 'circle']).optional(),
      radius: radius.optional(),
    })
    .superRefine((layer, ctx) => {
      if (layer.source === 'asset' && !layer.asset_id) ctx.addIssue({ code: 'custom', path: ['asset_id'], message: 'asset_id is needed when source is asset.' });
      if (layer.source !== 'asset' && layer.asset_id !== undefined) ctx.addIssue({ code: 'custom', path: ['asset_id'], message: 'asset_id is only for source asset.' });
      if (layer.source !== 'pod_photo' && layer.index !== undefined) ctx.addIssue({ code: 'custom', path: ['index'], message: 'index is only for source pod_photo.' });
    });

  const rect = z.strictObject({ type: z.literal('rect'), x, y, w, h, color, opacity: opacity.optional(), radius: radius.optional() });

  const pill = z.strictObject({
    type: z.literal('pill'),
    text: words,
    x,
    y,
    font,
    size,
    color,
    ink: color,
    radius: radius.optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
    max_width: w.optional(),
  });

  const wash = z.strictObject({ type: z.literal('wash'), y, h, color, from: opacity, to: opacity });

  const background = z
    .strictObject({
      color,
      asset_id: assetId.optional(),
      pod_photo: photoIndex.optional(),
      scrim: z.strictObject({ color, opacity }).optional(),
    })
    .refine((bg) => bg.asset_id === undefined || bg.pod_photo === undefined, { path: ['pod_photo'], message: 'Use asset_id or pod_photo, not both.' });

  return z.strictObject({
    background,
    layers: z
      .array(z.discriminatedUnion('type', [text, image, rect, pill, wash], { error: 'type must be text, image, rect, pill or wash.' }))
      .min(1, 'Add at least one layer.')
      .max(BANNER_LIMITS.layers, `At most ${BANNER_LIMITS.layers} layers.`),
  });
}

export type BannerDesign = z.infer<ReturnType<typeof designSchema>>;
export type DesignLayer = BannerDesign['layers'][number];

/** The layout out of its JSON, or a refusal naming each bad value. */
export function parseDesign(json: string, canvas: { width: number; height: number }): BannerDesign {
  if (json.length > BANNER_LIMITS.design_chars) throw badField('design_json', `The layout is longer than ${BANNER_LIMITS.design_chars} characters.`);
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw badField('design_json', 'It is not valid JSON.');
  }
  const parsed = designSchema(canvas).safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error, 'design_json');
  return parsed.data;
}
