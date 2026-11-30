import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { BANNER_THEMES } from '../../pod-promos-page/copy';
import type { PodBannerStyle } from '../../pod-promos-page/queries';
import { BANNER_LIMITS, BANNER_SIZES } from '../copy';
import type { PodBanner, PodBannerSize, PodBannerTemplateInput, PodBannerTemplateUpdate } from '../queries';

/** What the form holds; '' means "none" for every optional choice. */
export interface BannerFormValues {
  /** The pod's id once it was found; '' until then. Unused when editing. */
  pod: string;
  size: PodBannerSize;
  name: string;
  style: PodBannerStyle | '';
  background_asset_id: string;
  photo_asset_id: string;
  logo_asset_ids: string[];
  sticker_asset_id: string;
  headline: string;
  cta_text: string;
}

/** Making a banner picks its pod; editing keeps the pod it was made for. */
export type BannerFormMode = 'create' | 'edit';

const SIZE_VALUES = BANNER_SIZES as readonly [PodBannerSize, ...PodBannerSize[]];
const STYLE_VALUES = ['', ...BANNER_THEMES] as readonly ['', ...PodBannerStyle[]];

const limit = (t: Translate, key: string, max: number) => t(key, { vars: { max: String(max) } });

/** The server's own rules (createPodBanner / updatePodBanner): a pod, a size, short words, at most three logos. */
export const bannerSchema = (t: Translate = fallbackT, mode: BannerFormMode = 'create') =>
  z.object({
    pod: mode === 'create' ? z.string().trim().min(1, t('marketing.banners.podRequired')) : z.string(),
    size: z.enum(SIZE_VALUES, { error: t('marketing.banners.sizeRequired') }),
    name: z.string().trim().max(BANNER_LIMITS.name, limit(t, 'marketing.banners.nameTooLong', BANNER_LIMITS.name)),
    style: z.enum(STYLE_VALUES),
    background_asset_id: z.string(),
    photo_asset_id: z.string(),
    logo_asset_ids: z.array(z.string()).max(BANNER_LIMITS.logos, limit(t, 'marketing.banners.tooManyLogos', BANNER_LIMITS.logos)),
    sticker_asset_id: z.string(),
    headline: z.string().trim().max(BANNER_LIMITS.headline, limit(t, 'marketing.banners.headlineTooLong', BANNER_LIMITS.headline)),
    cta_text: z.string().trim().max(BANNER_LIMITS.cta, limit(t, 'marketing.banners.ctaTooLong', BANNER_LIMITS.cta)),
  });

export const blankBannerValues = (): BannerFormValues => ({
  pod: '',
  size: 'PORTRAIT',
  name: '',
  style: '',
  background_asset_id: '',
  photo_asset_id: '',
  logo_asset_ids: [],
  sticker_asset_id: '',
  headline: '',
  cta_text: '',
});

/** A saved template banner's choices, for editing. */
export function bannerValuesOf(banner: Pick<PodBanner, 'pod_id' | 'size' | 'name' | 'template'>): BannerFormValues {
  const template = banner.template;
  return {
    pod: banner.pod_id,
    size: banner.size,
    name: banner.name,
    style: template?.style ?? '',
    background_asset_id: template?.background_asset_id ?? '',
    photo_asset_id: template?.photo_asset_id ?? '',
    logo_asset_ids: [...(template?.logo_asset_ids ?? [])],
    sticker_asset_id: template?.sticker_asset_id ?? '',
    headline: template?.headline ?? '',
    cta_text: template?.cta_text ?? '',
  };
}

/** A blank choice is sent as none, so the server falls back to its own default. */
const orNull = (value: string): string | null => value.trim() || null;

export const toBannerUpdate = (values: BannerFormValues): PodBannerTemplateUpdate => ({
  size: values.size,
  name: orNull(values.name),
  style: values.style || null,
  background_asset_id: orNull(values.background_asset_id),
  photo_asset_id: orNull(values.photo_asset_id),
  logo_asset_ids: [...values.logo_asset_ids],
  sticker_asset_id: orNull(values.sticker_asset_id),
  headline: orNull(values.headline),
  cta_text: orNull(values.cta_text),
});

export const toBannerInput = (values: BannerFormValues): PodBannerTemplateInput => ({ pod: values.pod.trim(), ...toBannerUpdate(values) });

export interface BannerFormProps {
  mode: BannerFormMode;
  defaultValues: BannerFormValues;
  busy: boolean;
  onSubmit: (values: BannerFormValues) => void;
  /** Editing in a dialog offers Cancel; the New banner page leaves by its own Back. */
  onCancel?: () => void;
}
