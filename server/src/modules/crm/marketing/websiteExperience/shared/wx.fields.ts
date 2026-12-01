import { OCCASION_GARLAND_STYLES, OCCASION_MOTIONS, OCCASION_OVERLAY_STYLES, OCCASION_SHAPES } from '../../occasions/occasion.types';
import type { WxFieldDef } from './wx.types';

/**
 * The values a component can take, each written once. A component lists the
 * ones it uses (wx.registry.campaign / wx.registry.occasion); the console's
 * form, the validator, the websites and the MCP tools all read that list.
 */

/** Reads as "is filled in". */
export const ANY = '*';

export const WX_THEMES = ['SITE', 'LIGHT', 'DARK', 'BRAND', 'CUSTOM'] as const;
export const WX_ALIGNS = ['LEFT', 'CENTER', 'RIGHT'] as const;
export const WX_SIZES = ['SMALL', 'MEDIUM', 'LARGE'] as const;
export const WX_CORNERS = ['BOTTOM_RIGHT', 'BOTTOM_LEFT'] as const;
export const WX_IMAGE_POSITIONS = ['LEFT', 'RIGHT', 'TOP', 'BACKGROUND'] as const;
export const WX_COUNTDOWN_ENDS = ['HIDE', 'SHOW_TEXT'] as const;
export const WX_LEAD_TYPES = ['GENERAL', 'VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'ECOMM_LEAD'] as const;
export const WX_FORM_FIELDS = ['EMAIL', 'PHONE', 'CITY', 'ADDRESS', 'ORGANISATION', 'INSTAGRAM', 'MESSAGE'] as const;
export const WX_INTENSITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export const WX_SIDES = ['LEFT', 'RIGHT', 'BOTH'] as const;
export const WX_CORNERS_ALL = ['TOP_LEFT', 'TOP_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_RIGHT'] as const;
export const WX_GARLANDS = OCCASION_GARLAND_STYLES.filter((style) => style !== 'NONE');
export const WX_OVERLAYS = OCCASION_OVERLAY_STYLES.filter((style) => style !== 'NONE');

export type WxLeadType = (typeof WX_LEAD_TYPES)[number];
export type WxFormField = (typeof WX_FORM_FIELDS)[number];

/** Duncit's brand colour: what a component wears unless a website's own theme is picked. */
export const BRAND_COLOR = '#F82C2E';

const required = (field: WxFieldDef): WxFieldDef => ({ ...field, required: true });

/** The same field, asked for only while `field` holds one of `values`. */
const when = (def: WxFieldDef, field: string, values: readonly string[]): WxFieldDef => ({ ...def, depends_on: { field, values } });

const HEADING: WxFieldDef = { key: 'heading', type: 'TEXT', group: 'CONTENT', max_length: 90, help: 'The main line.' };
const BODY: WxFieldDef = { key: 'body', type: 'LONG_TEXT', group: 'CONTENT', max_length: 320, help: 'One or two sentences under the main line.' };
const CTA_LABEL: WxFieldDef = { key: 'cta_label', type: 'TEXT', group: 'ACTION', max_length: 28, help: 'The words on the button. Needs cta_url.' };
const CTA_URL: WxFieldDef = {
  key: 'cta_url',
  type: 'LINK',
  group: 'ACTION',
  max_length: 600,
  help: 'Where the button goes: a path on the same website (/contact, #pricing), a Duncit address or short link, an app store, or a Duncit social profile.',
};
const IMAGE_DESKTOP: WxFieldDef = { key: 'image_desktop', type: 'IMAGE', group: 'MEDIA', max_length: 600, help: 'The picture, as an uploaded media address.' };
const COUNTDOWN_TO: WxFieldDef = { key: 'countdown_to', type: 'DATETIME', group: 'COUNTDOWN', help: 'The moment it counts down to (ISO 8601).' };
const PAGE_SLUG: WxFieldDef = { key: 'page_slug', type: 'SLUG', group: 'PAGE', max_length: 60, help: 'The last part of the page address, in lower case with hyphens. Unique across every page of its kind on a website.' };

export const FIELD = {
  eyebrow: { key: 'eyebrow', type: 'TEXT', group: 'CONTENT', max_length: 40, help: 'A short line above the heading.' },
  heading: HEADING,
  headingRequired: required(HEADING),
  body: BODY,
  bodyRequired: required(BODY),
  badge: { key: 'badge', type: 'TEXT', group: 'CONTENT', max_length: 24, help: 'A short label on a chip, such as "New" or "Ends Sunday".' },
  ctaLabel: CTA_LABEL,
  ctaLabelRequired: required(CTA_LABEL),
  ctaUrl: required(when(CTA_URL, 'cta_label', [ANY])),
  ctaUrlRequired: required(CTA_URL),
  secondaryCtaLabel: { key: 'secondary_cta_label', type: 'TEXT', group: 'ACTION', max_length: 28, help: 'A second, quieter button.' },
  secondaryCtaUrl: required(when({ ...CTA_URL, key: 'secondary_cta_url', help: 'Where the second button goes; the same rules as cta_url.' }, 'secondary_cta_label', [ANY])),
  imageDesktop: IMAGE_DESKTOP,
  imageDesktopRequired: required(IMAGE_DESKTOP),
  imageMobile: { key: 'image_mobile', type: 'IMAGE', group: 'MEDIA', max_length: 600, help: 'The picture phones get instead. The desktop one is used when it is empty.' },
  imageAlt: when({ key: 'image_alt', type: 'TEXT', group: 'MEDIA', max_length: 140, help: 'What the picture shows, for people who cannot see it. Leave empty when the picture only decorates.' }, 'image_desktop', [ANY]),
  imagePosition: when({ key: 'image_position', type: 'ENUM', group: 'APPEARANCE', options: WX_IMAGE_POSITIONS, default: 'RIGHT', help: 'Where the picture sits beside the words.' }, 'image_desktop', [ANY]),
  videoUrl: { key: 'video_url', type: 'VIDEO', group: 'MEDIA', required: true, max_length: 600, help: 'The video, as an uploaded media address (MP4 or WebM).' },
  videoPoster: { key: 'video_poster', type: 'IMAGE', group: 'MEDIA', required: true, max_length: 600, help: 'The still shown before the video plays.' },
  videoLoop: { key: 'video_loop', type: 'BOOLEAN', group: 'MEDIA', default: false, help: 'Plays silently on a loop while on screen. Off, the visitor presses play. Sound never starts by itself, and nothing moves for a visitor who asked for less motion.' },
  videoTranscript: { key: 'video_transcript', type: 'LONG_TEXT', group: 'MEDIA', max_length: 1500, help: 'What is said in the video, for people who cannot hear it.' },
  theme: { key: 'theme', type: 'ENUM', group: 'APPEARANCE', options: WX_THEMES, default: 'BRAND', help: 'SITE wears the website’s own colours, LIGHT and DARK a plain surface, BRAND Duncit red, CUSTOM the colours given here.' },
  themeSite: { key: 'theme', type: 'ENUM', group: 'APPEARANCE', options: WX_THEMES, default: 'SITE', help: 'SITE wears the website’s own colours, LIGHT and DARK a plain surface, BRAND Duncit red, CUSTOM the colours given here.' },
  backgroundColor: when({ key: 'background_color', type: 'COLOR', group: 'APPEARANCE', required: true, help: 'The surface, as #RRGGBB.' }, 'theme', ['CUSTOM']),
  textColor: when({ key: 'text_color', type: 'COLOR', group: 'APPEARANCE', required: true, help: 'The words, as #RRGGBB. They must be readable on the surface (4.5:1).' }, 'theme', ['CUSTOM']),
  buttonColor: when({ key: 'button_color', type: 'COLOR', group: 'APPEARANCE', help: 'The button, as #RRGGBB. Its words are black or white, whichever reads better.' }, 'theme', ['CUSTOM']),
  align: { key: 'align', type: 'ENUM', group: 'APPEARANCE', options: WX_ALIGNS, default: 'LEFT', help: 'How the words line up.' },
  alignCenter: { key: 'align', type: 'ENUM', group: 'APPEARANCE', options: WX_ALIGNS, default: 'CENTER', help: 'How the words line up.' },
  size: { key: 'size', type: 'ENUM', group: 'APPEARANCE', options: WX_SIZES, default: 'MEDIUM', help: 'How much room it takes.' },
  position: { key: 'position', type: 'ENUM', group: 'APPEARANCE', options: WX_CORNERS, default: 'BOTTOM_RIGHT', help: 'The corner it sits in. It moves up by itself above a bar or the privacy notice.' },
  sticky: { key: 'sticky', type: 'BOOLEAN', group: 'APPEARANCE', default: false, help: 'Stays at the top as the page scrolls.' },
  showCountdown: { key: 'show_countdown', type: 'BOOLEAN', group: 'COUNTDOWN', default: false, help: 'Adds a countdown.' },
  countdownToRequired: required(COUNTDOWN_TO),
  countdownTo: required(when(COUNTDOWN_TO, 'show_countdown', ['true'])),
  countdownEnd: { key: 'countdown_end', type: 'ENUM', group: 'COUNTDOWN', options: WX_COUNTDOWN_ENDS, default: 'HIDE', help: 'What happens at zero: the component goes away, or words take the place of the numbers.' },
  countdownEndOptional: when({ key: 'countdown_end', type: 'ENUM', group: 'COUNTDOWN', options: WX_COUNTDOWN_ENDS, default: 'HIDE', help: 'What happens at zero: the component goes away, or words take the place of the numbers.' }, 'show_countdown', ['true']),
  countdownEndText: required(when({ key: 'countdown_end_text', type: 'TEXT', group: 'COUNTDOWN', max_length: 80, help: 'The words shown at zero.' }, 'countdown_end', ['SHOW_TEXT'])),
  showForm: { key: 'show_form', type: 'BOOLEAN', group: 'FORM', default: false, help: 'Adds the lead form to the page.' },
  leadType: { key: 'lead_type', type: 'ENUM', group: 'FORM', required: true, options: WX_LEAD_TYPES, default: 'GENERAL', help: 'What a person who sends the form becomes: a CRM lead of that kind, or GENERAL for a contact enquiry. Somebody the CRM already has is added to their lead, never written twice.' },
  formFields: { key: 'form_fields', type: 'ENUM_LIST', group: 'FORM', required: true, options: WX_FORM_FIELDS, default: ['EMAIL', 'PHONE', 'CITY'], help: 'What the form asks besides the name. EMAIL or PHONE is needed; a venue lead also needs CITY and ADDRESS.' },
  formSubmitLabel: { key: 'form_submit_label', type: 'TEXT', group: 'FORM', required: true, max_length: 28, default: 'Send', help: 'The words on the form’s button.' },
  formConsent: { key: 'form_consent', type: 'LONG_TEXT', group: 'FORM', required: true, max_length: 240, default: 'I agree that Duncit may contact me about this.', help: 'What the person agrees to when they tick the box; it is always asked.' },
  formSuccessHeading: { key: 'form_success_heading', type: 'TEXT', group: 'FORM', required: true, max_length: 80, default: 'Thank you', help: 'The heading after it was sent.' },
  formSuccessBody: { key: 'form_success_body', type: 'LONG_TEXT', group: 'FORM', max_length: 240, default: 'Our team will get in touch with you.', help: 'The line after it was sent.' },
  pageSlugRequired: required(PAGE_SLUG),
  pageSeoTitle: { key: 'page_seo_title', type: 'TEXT', group: 'PAGE', required: true, max_length: 70, help: 'The page’s title in the browser tab and when shared.' },
  pageSeoDescription: { key: 'page_seo_description', type: 'LONG_TEXT', group: 'PAGE', required: true, max_length: 170, help: 'The page’s description when shared.' },
  sections: { key: 'sections', type: 'SECTIONS', group: 'PAGE', max: 6, help: 'Up to six blocks under the top of the page: a heading, a paragraph and a picture each.' },
  shapes: { key: 'shapes', type: 'ENUM_LIST', group: 'EFFECT', required: true, options: OCCASION_SHAPES, max: 5, help: 'The marks that are drawn.' },
  colors: { key: 'colors', type: 'COLORS', group: 'EFFECT', max: 6, help: 'Up to six colours as #RRGGBB. Empty keeps the effect’s own.' },
  motion: { key: 'motion', type: 'ENUM', group: 'EFFECT', options: OCCASION_MOTIONS, default: 'FALL', help: 'How the marks move. Nothing moves for a visitor who asked for less motion.' },
  intensity: { key: 'intensity', type: 'ENUM', group: 'EFFECT', options: WX_INTENSITIES, default: 'MEDIUM', help: 'How many there are and how fast.' },
  garlandStyle: { key: 'garland_style', type: 'ENUM', group: 'EFFECT', required: true, options: WX_GARLANDS, default: 'STRING_LIGHTS', help: 'What hangs under the header.' },
  overlayStyle: { key: 'overlay_style', type: 'ENUM', group: 'EFFECT', options: WX_OVERLAYS, default: 'GLOW_TOP', help: 'A soft wash behind the page.' },
  overlayColor: { key: 'overlay_color', type: 'COLOR', group: 'EFFECT', required: true, help: 'The wash, as #RRGGBB.' },
  side: { key: 'side', type: 'ENUM', group: 'APPEARANCE', options: WX_SIDES, default: 'BOTH', help: 'Which side of the header it decorates.' },
  corners: { key: 'corners', type: 'ENUM_LIST', group: 'APPEARANCE', required: true, options: WX_CORNERS_ALL, default: ['TOP_LEFT', 'TOP_RIGHT'], help: 'The corners of the screen it sits in.' },
  lightPrimary: { key: 'light_primary', type: 'COLOR', group: 'APPEARANCE', required: true, help: 'The accent in the light theme, as #RRGGBB.' },
  darkPrimary: { key: 'dark_primary', type: 'COLOR', group: 'APPEARANCE', required: true, help: 'The accent in the dark theme, as #RRGGBB.' },
  lightBackground: { key: 'light_background', type: 'COLOR', group: 'APPEARANCE', help: 'The page in the light theme, as #RRGGBB. The website’s words must stay readable on it.' },
  darkBackground: { key: 'dark_background', type: 'COLOR', group: 'APPEARANCE', help: 'The page in the dark theme, as #RRGGBB. The website’s words must stay readable on it.' },
  logoLight: { key: 'logo_light', type: 'IMAGE', group: 'MEDIA', required: true, max_length: 600, help: 'The logo for this occasion. It takes the size of the usual one.' },
  logoDark: { key: 'logo_dark', type: 'IMAGE', group: 'MEDIA', max_length: 600, help: 'The logo in the dark theme. The other one is used when it is empty.' },
} satisfies Record<string, WxFieldDef>;

/** Picture, its phone version and its words for people who cannot see it. */
export const PICTURE: readonly WxFieldDef[] = [FIELD.imageDesktop, FIELD.imageMobile, FIELD.imageAlt];
export const PICTURE_REQUIRED: readonly WxFieldDef[] = [FIELD.imageDesktopRequired, FIELD.imageMobile, FIELD.imageAlt];
export const CUSTOM_COLORS: readonly WxFieldDef[] = [FIELD.backgroundColor, FIELD.textColor, FIELD.buttonColor];
export const ONE_BUTTON: readonly WxFieldDef[] = [FIELD.ctaLabel, FIELD.ctaUrl];
export const ONE_BUTTON_REQUIRED: readonly WxFieldDef[] = [FIELD.ctaLabelRequired, FIELD.ctaUrlRequired];
export const TWO_BUTTONS: readonly WxFieldDef[] = [...ONE_BUTTON, FIELD.secondaryCtaLabel, FIELD.secondaryCtaUrl];
export const OPTIONAL_COUNTDOWN: readonly WxFieldDef[] = [FIELD.showCountdown, FIELD.countdownTo, FIELD.countdownEndOptional, FIELD.countdownEndText];
export const COUNTDOWN: readonly WxFieldDef[] = [FIELD.countdownToRequired, FIELD.countdownEnd, FIELD.countdownEndText];

export const FORM: readonly WxFieldDef[] = [
  FIELD.leadType,
  FIELD.formFields,
  FIELD.formSubmitLabel,
  FIELD.formConsent,
  FIELD.formSuccessHeading,
  FIELD.formSuccessBody,
];

/** The form on a page that has one only when it is asked for. */
export const OPTIONAL_FORM: readonly WxFieldDef[] = [FIELD.showForm, ...FORM.map((field) => ({ ...field, depends_on: { field: 'show_form', values: ['true'] } }))];
