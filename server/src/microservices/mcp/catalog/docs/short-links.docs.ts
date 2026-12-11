import { CUSTOM_CODE_MAX, CUSTOM_CODE_MIN } from '@modules/crm/marketing/shortLink.codes';
import type { FieldDocs } from '../field-docs';

/** Marketing › Short Links and External Links: a link's own path after duncit.com/. */

const PATH = `${CUSTOM_CODE_MIN} to ${CUSTOM_CODE_MAX} lowercase letters, digits and single hyphens, e.g. diwali-sale`;

export const SHORT_LINK_DOCS: FieldDocs = {
  'QUERY:shortLinkCodeCheck': {
    summary:
      'Marketing: whether a path the user wants for a new short or external link is free (not a page of the Duncit website, not used by another link), and the full link it would make. Ask this before createShortLink with a code, and tell the user when it is not available.',
    args: {
      code: { text: `The path the user asked for: ${PATH}. Upper case is read as lower case.`, minLength: CUSTOM_CODE_MIN, maxLength: CUSTOM_CODE_MAX },
    },
  },
  'QUERY:shortLinkLive': {
    summary:
      'Whether duncit.com/<code> opens a link right now: true only when an active link has that code. Public and read-only. To check a path for a new link, use shortLinkCodeCheck instead.',
    args: { code: 'The part after duncit.com/, a generated code such as aB3xY9Zq or a path of its own such as diwali-sale.' },
  },
  'MUTATION:createShortLink': {
    args: {
      'input.code': {
        text: `Only when the user asked for their own path after duncit.com/: ${PATH}. Check it with shortLinkCodeCheck first. Leave it out for a random code. It cannot be changed after the link is created.`,
        minLength: CUSTOM_CODE_MIN,
        maxLength: CUSTOM_CODE_MAX,
      },
    },
  },
};
