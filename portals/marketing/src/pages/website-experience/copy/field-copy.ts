import type {
  WebsiteExperienceAlign,
  WebsiteExperienceCorner,
  WebsiteExperienceCountdownEnd,
  WebsiteExperienceFieldGroup,
  WebsiteExperienceFormField,
  WebsiteExperienceImagePosition,
  WebsiteExperienceIntensity,
  WebsiteExperienceLeadType,
  WebsiteExperienceScreenCorner,
  WebsiteExperienceSide,
  WebsiteExperienceSize,
  WebsiteExperienceTheme,
} from '@duncit/gql-types';
import type { Translate } from '@duncit/shell';
import { GARLAND_LABEL, MOTION_LABEL, OVERLAY_LABEL, SHAPE_LABEL } from '../../occasions-page/occasion-theme-form/form-copy';
import type { FieldDef, FieldKey } from '../types';

/** The console's own words for the values a component takes. A value the console was not told about shows the registry's. */
export const FIELD_LABEL: Readonly<Record<FieldKey, string>> = {
  eyebrow: 'marketing.websiteExperience.field.eyebrow',
  heading: 'marketing.websiteExperience.field.heading',
  body: 'marketing.websiteExperience.field.body',
  badge: 'marketing.websiteExperience.field.badge',
  cta_label: 'marketing.websiteExperience.field.ctaLabel',
  cta_url: 'marketing.websiteExperience.field.ctaUrl',
  secondary_cta_label: 'marketing.websiteExperience.field.secondaryCtaLabel',
  secondary_cta_url: 'marketing.websiteExperience.field.secondaryCtaUrl',
  image_desktop: 'marketing.websiteExperience.field.imageDesktop',
  image_mobile: 'marketing.websiteExperience.field.imageMobile',
  image_alt: 'marketing.websiteExperience.field.imageAlt',
  image_position: 'marketing.websiteExperience.field.imagePosition',
  video_url: 'marketing.websiteExperience.field.videoUrl',
  video_poster: 'marketing.websiteExperience.field.videoPoster',
  video_loop: 'marketing.websiteExperience.field.videoLoop',
  video_transcript: 'marketing.websiteExperience.field.videoTranscript',
  theme: 'marketing.websiteExperience.field.theme',
  background_color: 'marketing.websiteExperience.field.backgroundColor',
  text_color: 'marketing.websiteExperience.field.textColor',
  button_color: 'marketing.websiteExperience.field.buttonColor',
  align: 'marketing.websiteExperience.field.align',
  size: 'marketing.websiteExperience.field.size',
  position: 'marketing.websiteExperience.field.position',
  sticky: 'marketing.websiteExperience.field.sticky',
  show_countdown: 'marketing.websiteExperience.field.showCountdown',
  countdown_to: 'marketing.websiteExperience.field.countdownTo',
  countdown_end: 'marketing.websiteExperience.field.countdownEnd',
  countdown_end_text: 'marketing.websiteExperience.field.countdownEndText',
  show_form: 'marketing.websiteExperience.field.showForm',
  lead_type: 'marketing.websiteExperience.field.leadType',
  form_fields: 'marketing.websiteExperience.field.formFields',
  form_submit_label: 'marketing.websiteExperience.field.formSubmitLabel',
  form_consent: 'marketing.websiteExperience.field.formConsent',
  form_success_heading: 'marketing.websiteExperience.field.formSuccessHeading',
  form_success_body: 'marketing.websiteExperience.field.formSuccessBody',
  page_slug: 'marketing.websiteExperience.field.pageSlug',
  page_seo_title: 'marketing.websiteExperience.field.pageSeoTitle',
  page_seo_description: 'marketing.websiteExperience.field.pageSeoDescription',
  sections: 'marketing.websiteExperience.field.sections',
  shapes: 'marketing.websiteExperience.field.shapes',
  colors: 'marketing.websiteExperience.field.colors',
  motion: 'marketing.websiteExperience.field.motion',
  intensity: 'marketing.websiteExperience.field.intensity',
  garland_style: 'marketing.websiteExperience.field.garlandStyle',
  overlay_style: 'marketing.websiteExperience.field.overlayStyle',
  overlay_color: 'marketing.websiteExperience.field.overlayColor',
  side: 'marketing.websiteExperience.field.side',
  corners: 'marketing.websiteExperience.field.corners',
  light_primary: 'marketing.websiteExperience.field.lightPrimary',
  dark_primary: 'marketing.websiteExperience.field.darkPrimary',
  light_background: 'marketing.websiteExperience.field.lightBackground',
  dark_background: 'marketing.websiteExperience.field.darkBackground',
  logo_light: 'marketing.websiteExperience.field.logoLight',
  logo_dark: 'marketing.websiteExperience.field.logoDark',
};

const FIELD_HINT: Readonly<Partial<Record<FieldKey, string>>> = {
  badge: 'marketing.websiteExperience.fieldHint.badge',
  cta_url: 'marketing.websiteExperience.fieldHint.ctaUrl',
  secondary_cta_label: 'marketing.websiteExperience.fieldHint.secondaryCtaLabel',
  image_mobile: 'marketing.websiteExperience.fieldHint.imageMobile',
  image_alt: 'marketing.websiteExperience.fieldHint.imageAlt',
  video_loop: 'marketing.websiteExperience.fieldHint.videoLoop',
  video_poster: 'marketing.websiteExperience.fieldHint.videoPoster',
  video_transcript: 'marketing.websiteExperience.fieldHint.videoTranscript',
  theme: 'marketing.websiteExperience.fieldHint.theme',
  text_color: 'marketing.websiteExperience.fieldHint.textColor',
  button_color: 'marketing.websiteExperience.fieldHint.buttonColor',
  position: 'marketing.websiteExperience.fieldHint.position',
  countdown_end: 'marketing.websiteExperience.fieldHint.countdownEnd',
  lead_type: 'marketing.websiteExperience.fieldHint.leadType',
  form_fields: 'marketing.websiteExperience.fieldHint.formFields',
  form_consent: 'marketing.websiteExperience.fieldHint.formConsent',
  page_slug: 'marketing.websiteExperience.fieldHint.pageSlug',
  page_seo_title: 'marketing.websiteExperience.fieldHint.pageSeoTitle',
  page_seo_description: 'marketing.websiteExperience.fieldHint.pageSeoDescription',
  colors: 'marketing.websiteExperience.fieldHint.colors',
  motion: 'marketing.websiteExperience.fieldHint.motion',
  light_background: 'marketing.websiteExperience.fieldHint.background',
  dark_background: 'marketing.websiteExperience.fieldHint.background',
  logo_light: 'marketing.websiteExperience.fieldHint.logoLight',
  logo_dark: 'marketing.websiteExperience.fieldHint.logoDark',
};

export const FIELD_GROUP_LABEL: Readonly<Record<WebsiteExperienceFieldGroup, string>> = {
  CONTENT: 'marketing.websiteExperience.fieldGroup.content',
  ACTION: 'marketing.websiteExperience.fieldGroup.action',
  MEDIA: 'marketing.websiteExperience.fieldGroup.media',
  APPEARANCE: 'marketing.websiteExperience.fieldGroup.appearance',
  COUNTDOWN: 'marketing.websiteExperience.fieldGroup.countdown',
  FORM: 'marketing.websiteExperience.fieldGroup.form',
  EFFECT: 'marketing.websiteExperience.fieldGroup.effect',
  PAGE: 'marketing.websiteExperience.fieldGroup.page',
};

const THEME_LABEL: Readonly<Record<WebsiteExperienceTheme, string>> = {
  SITE: 'marketing.websiteExperience.option.themeSite',
  LIGHT: 'marketing.websiteExperience.option.themeLight',
  DARK: 'marketing.websiteExperience.option.themeDark',
  BRAND: 'marketing.websiteExperience.option.themeBrand',
  CUSTOM: 'marketing.websiteExperience.option.themeCustom',
};

const ALIGN_LABEL: Readonly<Record<WebsiteExperienceAlign, string>> = {
  LEFT: 'marketing.websiteExperience.option.left',
  CENTER: 'marketing.websiteExperience.option.center',
  RIGHT: 'marketing.websiteExperience.option.right',
};

const SIZE_LABEL: Readonly<Record<WebsiteExperienceSize, string>> = {
  SMALL: 'marketing.websiteExperience.option.small',
  MEDIUM: 'marketing.websiteExperience.option.medium',
  LARGE: 'marketing.websiteExperience.option.large',
};

const POSITION_LABEL: Readonly<Record<WebsiteExperienceCorner, string>> = {
  BOTTOM_RIGHT: 'marketing.websiteExperience.option.bottomRight',
  BOTTOM_LEFT: 'marketing.websiteExperience.option.bottomLeft',
};

const CORNERS_LABEL: Readonly<Record<WebsiteExperienceScreenCorner, string>> = {
  ...POSITION_LABEL,
  TOP_LEFT: 'marketing.websiteExperience.option.topLeft',
  TOP_RIGHT: 'marketing.websiteExperience.option.topRight',
};

const IMAGE_POSITION_LABEL: Readonly<Record<WebsiteExperienceImagePosition, string>> = {
  LEFT: 'marketing.websiteExperience.option.left',
  RIGHT: 'marketing.websiteExperience.option.right',
  TOP: 'marketing.websiteExperience.option.top',
  BACKGROUND: 'marketing.websiteExperience.option.behind',
};

const COUNTDOWN_END_LABEL: Readonly<Record<WebsiteExperienceCountdownEnd, string>> = {
  HIDE: 'marketing.websiteExperience.option.countdownHide',
  SHOW_TEXT: 'marketing.websiteExperience.option.countdownText',
};

const INTENSITY_LABEL: Readonly<Record<WebsiteExperienceIntensity, string>> = {
  LOW: 'marketing.websiteExperience.option.low',
  MEDIUM: 'marketing.websiteExperience.option.mediumAmount',
  HIGH: 'marketing.websiteExperience.option.high',
};

const SIDE_LABEL: Readonly<Record<WebsiteExperienceSide, string>> = {
  LEFT: 'marketing.websiteExperience.option.left',
  RIGHT: 'marketing.websiteExperience.option.right',
  BOTH: 'marketing.websiteExperience.option.both',
};

export const LEAD_TYPE_LABEL: Readonly<Record<WebsiteExperienceLeadType, string>> = {
  GENERAL: 'marketing.websiteExperience.option.leadGeneral',
  VENUE_LEAD: 'marketing.websiteExperience.option.leadVenue',
  HOST_LEAD: 'marketing.websiteExperience.option.leadHost',
  CREATOR_LEAD: 'marketing.websiteExperience.option.leadCreator',
  COMMUNITY_LEAD: 'marketing.websiteExperience.option.leadCommunity',
  ECOMM_LEAD: 'marketing.websiteExperience.option.leadEcomm',
};

const FORM_FIELD_LABEL: Readonly<Record<WebsiteExperienceFormField, string>> = {
  EMAIL: 'marketing.websiteExperience.option.askEmail',
  PHONE: 'marketing.websiteExperience.option.askPhone',
  CITY: 'marketing.websiteExperience.option.askCity',
  ADDRESS: 'marketing.websiteExperience.option.askAddress',
  ORGANISATION: 'marketing.websiteExperience.option.askOrganisation',
  INSTAGRAM: 'marketing.websiteExperience.option.askInstagram',
  MESSAGE: 'marketing.websiteExperience.option.askMessage',
};

/** What the choices of a field are called, by the field. */
const OPTION_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  theme: THEME_LABEL,
  align: ALIGN_LABEL,
  size: SIZE_LABEL,
  position: POSITION_LABEL,
  corners: CORNERS_LABEL,
  image_position: IMAGE_POSITION_LABEL,
  countdown_end: COUNTDOWN_END_LABEL,
  intensity: INTENSITY_LABEL,
  side: SIDE_LABEL,
  lead_type: LEAD_TYPE_LABEL,
  form_fields: FORM_FIELD_LABEL,
  motion: MOTION_LABEL,
  garland_style: GARLAND_LABEL,
  overlay_style: OVERLAY_LABEL,
  shapes: SHAPE_LABEL,
};

const textOf = (labels: Readonly<Record<string, string>>, key: string): string | undefined => (Object.hasOwn(labels, key) ? labels[key] : undefined);

export function fieldLabel(t: Translate, field: Pick<FieldDef, 'key' | 'help'>): string {
  const key = textOf(FIELD_LABEL, field.key);
  return key ? t(key) : field.help;
}

export function fieldHint(t: Translate, field: Pick<FieldDef, 'key'>): string | undefined {
  const key = textOf(FIELD_HINT, field.key);
  return key ? t(key) : undefined;
}

/** The choices of an ENUM or ENUM_LIST field, as a select takes them. */
export const fieldOptions = (t: Translate, field: Pick<FieldDef, 'key' | 'options'>) =>
  field.options.map((value) => {
    const key = textOf(OPTION_LABELS[field.key] ?? {}, value);
    return { value, label: key ? t(key) : value };
  });
