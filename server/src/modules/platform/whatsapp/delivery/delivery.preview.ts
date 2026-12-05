import type { AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';

/**
 * The message as the recipient's WhatsApp would draw it: the approved template
 * with the values this message carried put in.
 *
 * A static link is shown exactly as the template holds it — nothing here
 * rewrites, shortens or tags a URL. A dynamic link (`{{n}}`) is filled with the
 * value the message carried; when that value was never recorded, the final
 * link says so (`final_url` empty, `value_known` false) instead of guessing.
 */

export interface PreviewButton {
  type: string;
  text: string;
  /** The link as the approved template holds it, `{{n}}` intact. */
  original_url: string;
  /** The link the recipient got. Equal to `original_url` for a static link; empty when its value is unknown. */
  final_url: string;
  value_known: boolean;
}

export interface MessagePreview {
  header: string;
  header_format: string;
  media_url: string;
  body: string;
  footer: string;
  buttons: PreviewButton[];
  /** Quick-reply labels and other non-link buttons. */
  replies: string[];
  /** A {{n}} the body needs that the message carried no value for. */
  missing_params: number[];
}

const PLACEHOLDER = /\{\{(\d+)\}\}/g;

/** Put `params` (1-based) into `text`; a missing value leaves its {{n}} showing. */
export function fill(text: string, params: readonly string[], missing?: Set<number>): string {
  return text.replaceAll(PLACEHOLDER, (whole, n: string) => {
    const value = params[Number(n) - 1];
    if (value === undefined || value === '') {
      missing?.add(Number(n));
      return whole;
    }
    return value;
  });
}

export function renderPreview(
  template: AisensyTemplate,
  message: {
    params: readonly string[];
    media_url: string;
    button_values: readonly { index: number; value: string }[];
  }
): MessagePreview {
  const missing = new Set<number>();
  const buttons = template.cta_buttons.map((button, index): PreviewButton => {
    if (!button.url_param)
      return {
        type: button.type,
        text: button.text,
        original_url: button.url,
        final_url: button.url,
        value_known: true,
      };
    const value = message.button_values.find((entry) => entry.index === index)?.value ?? '';
    return {
      type: button.type,
      text: button.text,
      original_url: button.url,
      final_url: value ? button.url.replace(`{{${button.url_param}}}`, value) : '',
      value_known: Boolean(value),
    };
  });
  const linkTexts = new Set(template.cta_buttons.map((button) => button.text));
  return {
    header: fill(template.header, message.params),
    header_format: template.header_format,
    media_url: message.media_url,
    body: fill(template.body, message.params, missing),
    footer: template.footer,
    buttons,
    replies: template.buttons.filter((label) => !linkTexts.has(label)),
    missing_params: [...missing].sort((a, b) => a - b),
  };
}
