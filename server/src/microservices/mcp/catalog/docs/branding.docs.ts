import type { ArgDoc, FieldDocs } from '../field-docs';

/** Admin › Branding and Login Pages: each studio app's own boot splash and login image and video. */

/** Required by the input, and empty is a value: it clears the art. */
const asset = (text: string): ArgDoc => ({ text: `${text} An https:// address, or empty for none.`, minLength: 0 });
const mediaType = (text: string): ArgDoc => ({ text, enum: ['IMAGE', 'VIDEO'] });

export const BRANDING_DOCS: FieldDocs = {
  'MUTATION:updateStudioLoginBackground': {
    summary:
      "Super Admin or Tech Manager: replace a studio app's login image and video (Admin > Login Pages), seen by everyone before they sign in. All four fields are saved, so read platform_studio_login_background first and send back what should stay. With both switches off the app shows its own picture; a video wins when both are on.",
    args: {
      app: 'A studio app: VENUE, HOST, CLUB, BRAND or GIG.',
      input: 'The whole login background.',
      'input.login_background_image_enabled': 'Show the image behind the sign-in form.',
      'input.login_background_image_url': asset('The login image.'),
      'input.login_background_video_enabled': 'Show the video behind the sign-in form.',
      'input.login_background_video_url': asset('The login video.'),
    },
  },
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
