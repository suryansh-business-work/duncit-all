import { COUNTDOWN, CUSTOM_COLORS, FIELD, ONE_BUTTON, ONE_BUTTON_REQUIRED, PICTURE, PICTURE_REQUIRED } from './wx.fields';
import { WX_DEVICES, type OccasionComponentType, type WxComponentDef, type WxFieldDef } from './wx.types';

type Def = Omit<WxComponentDef, 'kind' | 'type' | 'triggers' | 'devices' | 'intrusive' | 'dismissible' | 'group'> &
  Partial<Pick<WxComponentDef, 'triggers' | 'devices' | 'intrusive' | 'dismissible' | 'group'>>;

/** Marks drawn on the page: which ones, their colours, how they move and how many. */
const DRAWN: readonly WxFieldDef[] = [FIELD.shapes, FIELD.colors, FIELD.motion, FIELD.intensity];

const DEFS: Readonly<Record<OccasionComponentType, Def>> = {
  // ---- Decorative: nothing here ever takes a click.
  GREETING_STRIP: {
    category: 'DECORATIVE',
    layer: 'FLOW',
    placements: ['TOP_BAR', 'HEADER', 'FOOTER'],
    dismissible: true,
    fields: [FIELD.headingRequired, FIELD.shapes, FIELD.colors, FIELD.themeSite, ...CUSTOM_COLORS],
    help: 'A thin strip with a greeting between two small marks. At the top it gives way to a campaign’s announcement bar.',
  },
  FESTIVE_BAR: {
    category: 'DECORATIVE',
    layer: 'FLOW',
    placements: ['TOP_BAR'],
    dismissible: true,
    fields: [FIELD.headingRequired, FIELD.badge, ...ONE_BUTTON, FIELD.theme, ...CUSTOM_COLORS, FIELD.alignCenter],
    help: 'An announcement bar in the occasion’s colours. It gives way to a campaign’s.',
  },
  HEADER_GARLAND: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['HEADER'],
    group: 'GARLAND',
    fields: [FIELD.garlandStyle, FIELD.colors],
    help: 'Lights, bunting or marigolds hanging under the header.',
  },
  HEADER_ARTWORK: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['HEADER'],
    group: 'HEADER_ARTWORK',
    fields: [...PICTURE_REQUIRED.slice(0, 2), FIELD.side],
    help: 'A picture at the sides of the header, behind its links.',
  },
  BACKGROUND: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['OVERLAY'],
    group: 'BACKGROUND',
    fields: [FIELD.overlayStyle, FIELD.overlayColor, ...PICTURE.slice(0, 2)],
    help: 'A soft wash or a picture behind the page’s content.',
  },
  FOOTER_DECORATION: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['FOOTER'],
    group: 'FOOTER_DECORATION',
    fields: [...PICTURE_REQUIRED.slice(0, 2)],
    help: 'A picture along the top edge of the footer.',
  },
  CORNER_DECORATION: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['OVERLAY'],
    group: 'CORNERS',
    devices: ['DESKTOP', 'TABLET'],
    fields: [...PICTURE_REQUIRED.slice(0, 1), FIELD.corners],
    help: 'A picture in the corners of the screen. Not on phones, where it would cover the page.',
  },
  CONFETTI: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['OVERLAY'],
    group: 'CONFETTI',
    fields: [FIELD.colors, FIELD.intensity],
    help: 'One burst of confetti as the page opens, then nothing.',
  },
  FLOATING_ELEMENTS: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['OVERLAY'],
    group: 'FLOATING_ELEMENTS',
    fields: [...DRAWN],
    help: 'Marks that drift over the page (snow, petals, lanterns, hearts) without taking a click.',
  },
  FESTIVE_ICONS: {
    category: 'DECORATIVE',
    layer: 'DECORATION',
    placements: ['HERO', 'FOOTER'],
    group: null,
    fields: [FIELD.shapes, FIELD.colors],
    help: 'A still row of small festive marks.',
  },
  SEASONAL_ILLUSTRATION: {
    category: 'DECORATIVE',
    layer: 'FLOW',
    placements: ['INLINE_PRIMARY', 'INLINE_SECONDARY', 'FOOTER'],
    fields: [...PICTURE_REQUIRED],
    help: 'An illustration between two sections of the page.',
  },
  // ---- Branding
  THEME_OVERRIDE: {
    category: 'BRANDING',
    layer: 'THEME',
    placements: ['OVERLAY'],
    group: 'THEME',
    fields: [FIELD.lightPrimary, FIELD.darkPrimary, FIELD.lightBackground, FIELD.darkBackground],
    help: 'The website’s accent and page colours for as long as the occasion lasts.',
  },
  ACCENT_COLORS: {
    category: 'BRANDING',
    layer: 'THEME',
    placements: ['OVERLAY'],
    group: 'ACCENT',
    fields: [FIELD.lightPrimary, FIELD.darkPrimary],
    help: 'Only the accent colour. THEME_OVERRIDE wins when both are on.',
  },
  LOGO_VARIANT: {
    category: 'BRANDING',
    layer: 'THEME',
    placements: ['HEADER'],
    group: 'LOGO',
    fields: [FIELD.logoLight, FIELD.logoDark],
    help: 'The logo for this occasion, in the header and the footer.',
  },
  HERO_ARTWORK: {
    category: 'BRANDING',
    layer: 'DECORATION',
    placements: ['HERO'],
    group: 'HERO_ARTWORK',
    fields: [...PICTURE_REQUIRED.slice(0, 2)],
    help: 'A picture over the opening banner, behind its words.',
  },
  GREETING_TEXT: {
    category: 'BRANDING',
    layer: 'FLOW',
    placements: ['HEADER', 'INLINE_PRIMARY', 'FOOTER'],
    fields: [FIELD.headingRequired, FIELD.body, FIELD.alignCenter],
    help: 'A greeting written into the page.',
  },
  SEASONAL_BANNER: {
    category: 'BRANDING',
    layer: 'FLOW',
    placements: ['INLINE_PRIMARY', 'INLINE_SECONDARY'],
    dismissible: true,
    fields: [FIELD.eyebrow, FIELD.headingRequired, FIELD.body, ...ONE_BUTTON, ...PICTURE, FIELD.imagePosition, FIELD.themeSite, ...CUSTOM_COLORS, FIELD.align],
    help: 'A banner between two sections of the page.',
  },
  OCCASION_BADGE: {
    category: 'BRANDING',
    layer: 'DECORATION',
    placements: ['HEADER'],
    group: 'BADGE',
    fields: [{ ...FIELD.badge, required: true }, FIELD.theme, ...CUSTOM_COLORS],
    help: 'A small label beside the logo.',
  },
  // ---- Interactive
  GREETING_POPUP: {
    category: 'INTERACTIVE',
    layer: 'BLOCKING',
    placements: ['POPUP'],
    group: 'BLOCKING',
    intrusive: true,
    dismissible: true,
    triggers: ['DELAY', 'IMMEDIATE', 'SCROLL'],
    fields: [FIELD.headingRequired, FIELD.body, ...ONE_BUTTON, ...PICTURE, FIELD.themeSite, ...CUSTOM_COLORS, FIELD.alignCenter],
    help: 'A greeting in a dialog. A campaign’s popup comes first.',
  },
  CELEBRATION_CARD: {
    category: 'INTERACTIVE',
    layer: 'FLOATING',
    placements: ['FLOATING'],
    group: 'FLOATING',
    dismissible: true,
    triggers: ['DELAY', 'IMMEDIATE', 'SCROLL'],
    fields: [FIELD.headingRequired, FIELD.body, ...ONE_BUTTON, ...PICTURE, FIELD.themeSite, ...CUSTOM_COLORS, FIELD.position],
    help: 'A small card in a corner that can be closed.',
  },
  OCCASION_COUNTDOWN: {
    category: 'INTERACTIVE',
    layer: 'FLOW',
    placements: ['TOP_BAR', 'INLINE_PRIMARY', 'INLINE_SECONDARY'],
    dismissible: true,
    fields: [FIELD.headingRequired, ...COUNTDOWN, FIELD.theme, ...CUSTOM_COLORS, FIELD.alignCenter],
    help: 'Counts down to the occasion.',
  },
  OCCASION_CTA: {
    category: 'INTERACTIVE',
    layer: 'FLOATING',
    placements: ['FLOATING', 'INLINE_PRIMARY', 'INLINE_SECONDARY'],
    group: 'FLOATING',
    dismissible: true,
    triggers: ['IMMEDIATE', 'DELAY', 'SCROLL'],
    fields: [...ONE_BUTTON_REQUIRED, FIELD.theme, ...CUSTOM_COLORS, FIELD.position],
    help: 'One button for the occasion. A campaign’s floating button comes first in the same corner.',
  },
  CELEBRATION_PAGE: {
    category: 'INTERACTIVE',
    layer: 'PAGE',
    placements: ['PAGE'],
    fields: [FIELD.pageSlugRequired, FIELD.pageSeoTitle, FIELD.pageSeoDescription, FIELD.eyebrow, FIELD.headingRequired, FIELD.bodyRequired, ...ONE_BUTTON, ...PICTURE, FIELD.sections],
    help: 'A page of its own at /occasion/<page_slug>, inside the website’s header and footer.',
  },
};

const DEFAULTS = { group: null, intrusive: false, dismissible: false, triggers: ['IMMEDIATE'], devices: WX_DEVICES } as const satisfies Partial<WxComponentDef>;

export const OCCASION_REGISTRY: readonly WxComponentDef[] = (Object.entries(DEFS) as [OccasionComponentType, Def][]).map(([type, def]) => ({
  ...DEFAULTS,
  ...def,
  type,
  kind: 'OCCASION',
}));
