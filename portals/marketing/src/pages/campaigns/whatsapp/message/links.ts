import type { CampaignLink } from '../../queries';
import { addressesIn, linksIn } from '../../shared/text-links';
import { filledButtonUrl, type AisensyTemplate, type AisensyTemplateButton } from '../communications';
import { asFallback } from './variables';

/**
 * The links of a message, and which of them say who followed them. The server
 * finds and swaps them when it sends (whatsapp.links.ts); here they are found
 * the same way, so what is tracked is known before anything is sent.
 */

export { linksIn } from '../../shared/text-links';

/** A value as it is sent: each address in it swapped for one that is the reader's own. */
export function asSent(value: string, own: string): string {
  let sent = '';
  let from = 0;
  for (const [start, end] of addressesIn(value)) {
    sent += value.slice(from, start) + own;
    from = end;
  }
  return sent + value.slice(from);
}

/** Whether a template's button opens one of our own short addresses, so that each person can be given theirs. */
export const isOurs = (button: AisensyTemplateButton | undefined, base: string): boolean =>
  button !== undefined && base !== '' && button.url_param > 0 && button.url.startsWith(base);

/** PERSON: who followed it, and when. BUTTON: AiSensy says who pressed a button, not which one. */
export type LinkTracking = 'PERSON' | 'BUTTON';

export interface MessageLink {
  key: string;
  url: string;
  tracking: LinkTracking;
  /** Null in the text; else the words of the button it is on, as far as they are known. */
  button: string | null;
}

const inText = (url: string): MessageLink => ({ key: url, url, tracking: 'PERSON', button: null });
const textLinks = (values: readonly string[]): MessageLink[] => [...new Set(values.flatMap((value) => linksIn(asFallback(value))))].map(inText);

interface Written {
  template_params: readonly { value: string }[];
  buttons: readonly { index: number; value: string; url: string }[];
}

/** Every link a message being written carries, in the order it is read. */
export function messageLinks({ template_params, buttons }: Written, template: AisensyTemplate | null, base: string): MessageLink[] {
  const onButtons = (template?.cta_buttons ?? []).flatMap((button, index): MessageLink[] => {
    if (!button.url) return [];
    const row = buttons.find((one) => one.index === index);
    const link = { key: `button-${index}`, button: button.text };
    if (!isOurs(button, base)) return [{ ...link, url: filledButtonUrl(button.url, button.url_param, row?.value ?? ''), tracking: 'BUTTON' }];
    return row?.url ? [{ ...link, url: row.url, tracking: 'PERSON' }] : [];
  });
  return [...textLinks(template_params.map(({ value }) => value)), ...onButtons];
}

interface Stored {
  template_params: readonly string[];
  buttons: readonly { index: number; url: string }[];
}

/** The links a saved message would go out with, as far as it names them itself. */
export const savedLinks = ({ template_params, buttons }: Stored): MessageLink[] => [
  ...textLinks(template_params),
  ...buttons.filter(({ url }) => url).map(({ index, url }): MessageLink => ({ key: `button-${index}`, url, tracking: 'PERSON', button: '' })),
];

/** The links a message went out with. */
export const sentLinks = (links: readonly CampaignLink[]): MessageLink[] =>
  links.map(({ index, url, kind }) => ({ key: String(index), url, tracking: kind === 'CTA' ? 'BUTTON' : 'PERSON', button: kind === 'TEXT' ? null : '' }));
