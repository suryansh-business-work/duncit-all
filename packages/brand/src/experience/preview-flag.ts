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
