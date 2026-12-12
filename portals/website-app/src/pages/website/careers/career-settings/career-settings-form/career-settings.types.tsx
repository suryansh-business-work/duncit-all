import { z } from 'zod';
import { EMAIL, ISO_COUNTRY_CODE, PHONE_INTL_PLUS } from '@duncit/regex';
import type { CareerSettingsInput, CareerSettingsValues } from '../../queries';

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** The limits the server enforces on Careers Settings (server jobPost.validator.ts). */
export const CAREER_SETTINGS_LIMITS = { email: 254, name: 120, expiryDays: 365 } as const;

export const careerSettingsSchema = (t: Translate) => {
  const tooLong = (max: number) => t('websiteApp.careers.errors.tooLong', { vars: { max } });
  const days = t('websiteApp.careers.errors.wholeNumber', { vars: { max: CAREER_SETTINGS_LIMITS.expiryDays } });

  return z.object({
    hr_email: z
      .string()
      .trim()
      .min(1, t('websiteApp.careers.errors.required', { vars: { field: t('websiteApp.careers.settings.hrEmail') } }))
      .max(CAREER_SETTINGS_LIMITS.email, tooLong(CAREER_SETTINGS_LIMITS.email))
      .regex(EMAIL, t('websiteApp.careers.errors.email')),
    hr_name: z.string().trim().max(CAREER_SETTINGS_LIMITS.name, tooLong(CAREER_SETTINGS_LIMITS.name)),
    hr_phone: z.string().trim().refine((value) => !value || PHONE_INTL_PLUS.test(value), t('websiteApp.careers.errors.phone')),
    country_code: z
      .string()
      .trim()
      .toUpperCase()
      .refine((value) => !value || ISO_COUNTRY_CODE.test(value), t('websiteApp.careers.errors.country')),
    default_expiry_days: z
      .string()
      .refine((value) => {
        const number = Number(value);
        return value.trim() !== '' && Number.isInteger(number) && number >= 0 && number <= CAREER_SETTINGS_LIMITS.expiryDays;
      }, days),
    show_closed_jobs: z.boolean(),
    show_applicant_count: z.boolean(),
    require_phone: z.boolean(),
    require_resume: z.boolean(),
    notify_hr_on_application: z.boolean(),
  });
};

export type CareerSettingsFormValues = z.input<ReturnType<typeof careerSettingsSchema>>;
export type CareerSettingsFormOutput = z.output<ReturnType<typeof careerSettingsSchema>>;

export const toCareerSettingsValues = (settings: CareerSettingsValues): CareerSettingsFormValues => ({
  hr_email: settings.hr_email,
  hr_name: settings.hr_name,
  hr_phone: settings.hr_phone,
  country_code: settings.country_code,
  default_expiry_days: String(settings.default_expiry_days),
  show_closed_jobs: settings.show_closed_jobs,
  show_applicant_count: settings.show_applicant_count,
  require_phone: settings.require_phone,
  require_resume: settings.require_resume,
  notify_hr_on_application: settings.notify_hr_on_application,
});

export const toCareerSettingsInput = (values: CareerSettingsFormOutput): CareerSettingsInput => ({
  ...values,
  default_expiry_days: Number(values.default_expiry_days),
});
