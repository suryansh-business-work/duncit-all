import { captchaCopy, type CaptchaCopy } from '@duncit/i18n';

/**
 * Every word the renderer writes itself. What a campaign says is its own
 * content; these are the labels around it, resolved at build time with the
 * site's translator and handed to the page as data.
 */
const KEYS = {
  close: 'website.brand.experience.close',
  quickLink: 'website.brand.experience.quickLink',
  timeLeft: 'website.brand.experience.timeLeft',
  days: 'website.brand.experience.days',
  hours: 'website.brand.experience.hours',
  minutes: 'website.brand.experience.minutes',
  seconds: 'website.brand.experience.seconds',
  playVideo: 'website.brand.experience.playVideo',
  pauseVideo: 'website.brand.experience.pauseVideo',
  transcript: 'website.brand.experience.transcript',
  pauseMotion: 'website.brand.experience.pauseMotion',
  playMotion: 'website.brand.experience.playMotion',
  formName: 'website.brand.experience.form.name',
  formEmail: 'website.brand.experience.form.email',
  formPhone: 'website.brand.experience.form.phone',
  formCity: 'website.brand.experience.form.city',
  formAddress: 'website.brand.experience.form.address',
  formOrganisation: 'website.brand.experience.form.organisation',
  formInstagram: 'website.brand.experience.form.instagram',
  formMessage: 'website.brand.experience.form.message',
  formOptional: 'website.brand.experience.form.optional',
  formSending: 'website.brand.experience.form.sending',
  formNameRequired: 'website.brand.experience.form.nameRequired',
  formRequired: 'website.brand.experience.form.required',
  formEmailInvalid: 'website.brand.experience.form.emailInvalid',
  formPhoneInvalid: 'website.brand.experience.form.phoneInvalid',
  formInstagramInvalid: 'website.brand.experience.form.instagramInvalid',
  formConsentRequired: 'website.brand.experience.form.consentRequired',
  formFailed: 'website.brand.experience.form.failed',
  previewLabel: 'website.brand.experience.preview.label',
  previewExpired: 'website.brand.experience.preview.expired',
} as const;

export type ExperienceWord = keyof typeof KEYS;
export type ExperienceCopy = Readonly<Record<ExperienceWord, string>> & { readonly captcha: CaptchaCopy };

/** The renderer's words through a site's translator. */
export function experienceCopy(t: (key: string) => string): ExperienceCopy {
  const words = Object.fromEntries(Object.entries(KEYS).map(([word, key]) => [word, t(key)])) as Record<ExperienceWord, string>;
  return { ...words, captcha: captchaCopy(t) };
}
