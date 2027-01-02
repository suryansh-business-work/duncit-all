import type { ArgDoc, FieldDocs } from '../field-docs';

/** Admin › Branding: each studio app's own boot splash. The login art has no tool: 'login' is a denied word. */

/** Required by the input, and empty is a value: it clears the art. */
const asset = (text: string): ArgDoc => ({ text: `${text} An https:// address, or empty for none.`, minLength: 0 });
const mediaType = (text: string): ArgDoc => ({ text, enum: ['IMAGE', 'VIDEO'] });

export const BRANDING_DOCS: FieldDocs = {
  'MUTATION:updateStudioSplash': {
    summary:
      "Super Admin or Tech Manager: replace a studio app's boot splash (Admin > Branding), seen by everyone who opens it. All four fields are saved, so read platform_studio_splash first and send back what should stay. DUNCIT and CRM have none.",
    args: {
      app: 'A studio app: VENUE, HOST, CLUB, BRAND or GIG.',
      input: 'The whole splash.',
      'input.splash_url': asset('The splash art.'),
      'input.splash_type': mediaType('What splash_url is.'),
      'input.splash_fold_url': asset('The art for an unfolded foldable screen.'),
      'input.splash_fold_type': mediaType('What splash_fold_url is.'),
    },
  },
};
