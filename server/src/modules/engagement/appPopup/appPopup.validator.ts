import { isPathOrWebLink } from '@utils/url';

/** What a popup may show, whoever makes it: the console's own form, or a campaign. */

export const POPUP_CTA_LABEL_MAX = 60;
export const POPUP_CTA_URL_MAX = 500;

export interface PopupProblem {
  field: 'image_url' | 'cta_label' | 'cta_url';
  message: string;
}

export const popupImageProblem = (image_url: string): PopupProblem | null =>
  image_url.trim() ? null : { field: 'image_url', message: 'Popup image is required' };

export function popupCtaProblem({ cta_label, cta_url }: { cta_label: string; cta_url: string }): PopupProblem | null {
  if (!cta_url) return null;
  if (!cta_label) return { field: 'cta_label', message: 'A CTA link needs a button label' };
  // Both apps open http(s) outside and route paths inside; any other scheme
  // (javascript:, intent:) is refused here rather than trusted to each client.
  if (!isPathOrWebLink(cta_url)) return { field: 'cta_url', message: 'A CTA link must be an app path such as /earn or a web address (https://…)' };
  return null;
}
