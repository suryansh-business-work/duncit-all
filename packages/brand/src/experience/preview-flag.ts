/** The query parameter that carries a preview's token. */
export const PREVIEW_PARAM = 'wx_preview';

/** The preview token in an address; null when the page is not a preview. */
export const previewToken = (search: string = globalThis.location.search): string | null =>
  new URLSearchParams(search).get(PREVIEW_PARAM) || null;

/**
 * Whether this page is a campaign or occasion preview. Nothing that counts or
 * remembers a visit may start then: the visitor is staff looking at a draft.
 */
export const isExperiencePreview = (search: string = globalThis.location.search): boolean => previewToken(search) !== null;

const CONSOLES = ['https://marketing.duncit.com', 'https://staging.marketing.duncit.com'];
const LOCAL_CONSOLE = 'http://localhost:2015';

/**
 * Who may frame a preview, for a website server's Content-Security-Policy: the
 * Marketing console (Marketing › Website Campaigns), and the local one outside
 * production.
 */
export const previewFrameAncestors = (production: boolean): string =>
  ['frame-ancestors', "'self'", ...CONSOLES, ...(production ? [] : [LOCAL_CONSOLE])].join(' ');
