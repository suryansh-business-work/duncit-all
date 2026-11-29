import { z } from 'zod';
import { BANNER_STYLES, type BannerStyle } from '../podPromo/podPromo.types';
import { invalidInput } from '../mediaAsset/mediaAsset.errors';
import { BANNER_LIMITS, POD_BANNER_SIZES, type PodBannerSize } from './podBanner.types';

/**
 * What a person may send to make or change a banner, checked the same way for
 * the console form and an MCP client (the form mirrors these bounds in
 * portals/marketing banner-form).
 */
const OBJECT_ID = /^[a-f\d]{24}$/i;

const assetId = z.string().regex(OBJECT_ID, 'Use the id of a Media Library image.').nullish();
const blankable = (max: number, message: string) => z.string().trim().max(max, message).nullish();

const choiceFields = {
  size: z.enum(POD_BANNER_SIZES, { error: 'Pick PORTRAIT, SQUARE, STORY or LANDSCAPE.' }),
  name: blankable(BANNER_LIMITS.name, `A name is at most ${BANNER_LIMITS.name} characters.`),
  style: z.enum(BANNER_STYLES, { error: 'Pick one of the Duncit banner styles.' }).nullish(),
  background_asset_id: assetId,
  photo_asset_id: assetId,
  logo_asset_ids: z
    .array(z.string().regex(OBJECT_ID, 'Use the id of a Media Library image.'))
    .max(BANNER_LIMITS.logos, `At most ${BANNER_LIMITS.logos} logos.`)
    .refine((ids) => new Set(ids).size === ids.length, 'The same logo is picked twice.')
    .nullish(),
  sticker_asset_id: assetId,
  headline: blankable(BANNER_LIMITS.headline, `A headline is at most ${BANNER_LIMITS.headline} characters.`),
  cta_text: blankable(BANNER_LIMITS.cta, `The button text is at most ${BANNER_LIMITS.cta} characters.`),
};

const pod = z
  .string()
  .trim()
  .min(1, 'Give the pod: a link to its page, its short link or its id.')
  .max(BANNER_LIMITS.pod, 'That link is too long.');

const createSchema = z.object({ pod, ...choiceFields });
const updateSchema = z.object(choiceFields);
const designSchema = z.object({ pod, size: choiceFields.size, name: choiceFields.name, design_json: z.string().min(1, 'Write the layout.') });

/** A template banner's choices as stored: blanks are empty, unpicked images are null. */
export interface TemplateChoices {
  style: BannerStyle | null;
  background_asset_id: string | null;
  photo_asset_id: string | null;
  logo_asset_ids: string[];
  sticker_asset_id: string | null;
  headline: string;
  cta_text: string;
}

export interface TemplateValues {
  size: PodBannerSize;
  name: string;
  choices: TemplateChoices;
}

type ChoiceInput = z.infer<typeof updateSchema>;

function toValues(data: ChoiceInput): TemplateValues {
  return {
    size: data.size,
    name: data.name ?? '',
    choices: {
      style: data.style ?? null,
      background_asset_id: data.background_asset_id?.toLowerCase() ?? null,
      photo_asset_id: data.photo_asset_id?.toLowerCase() ?? null,
      logo_asset_ids: (data.logo_asset_ids ?? []).map((id) => id.toLowerCase()),
      sticker_asset_id: data.sticker_asset_id?.toLowerCase() ?? null,
      headline: data.headline ?? '',
      cta_text: data.cta_text ?? '',
    },
  };
}

export function parseCreate(input: unknown): TemplateValues & { pod: string } {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return { pod: parsed.data.pod, ...toValues(parsed.data) };
}

export function parseUpdate(input: unknown): TemplateValues {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return toValues(parsed.data);
}

export function parseDesignInput(input: unknown): { pod: string; size: PodBannerSize; name: string; design_json: string } {
  const parsed = designSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return { pod: parsed.data.pod, size: parsed.data.size, name: parsed.data.name ?? '', design_json: parsed.data.design_json };
}
