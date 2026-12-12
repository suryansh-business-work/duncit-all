import { CAREER_SETTINGS_KEY, CareerSettingsModel, type ICareerSettings } from './careerSettings.model';

export type CareerSettings = Pick<
  ICareerSettings,
  | 'hr_email'
  | 'hr_name'
  | 'hr_phone'
  | 'country_code'
  | 'default_expiry_days'
  | 'show_closed_jobs'
  | 'show_applicant_count'
  | 'require_phone'
  | 'require_resume'
  | 'notify_hr_on_application'
>;

const DEFAULTS: CareerSettings = {
  hr_email: '',
  hr_name: '',
  hr_phone: '',
  country_code: 'IN',
  default_expiry_days: 30,
  show_closed_jobs: false,
  show_applicant_count: false,
  require_phone: false,
  require_resume: false,
  notify_hr_on_application: true,
};

const toSettings = (doc: Partial<CareerSettings> | null): CareerSettings => ({
  hr_email: doc?.hr_email ?? DEFAULTS.hr_email,
  hr_name: doc?.hr_name ?? DEFAULTS.hr_name,
  hr_phone: doc?.hr_phone ?? DEFAULTS.hr_phone,
  country_code: doc?.country_code ?? DEFAULTS.country_code,
  default_expiry_days: doc?.default_expiry_days ?? DEFAULTS.default_expiry_days,
  show_closed_jobs: doc?.show_closed_jobs ?? DEFAULTS.show_closed_jobs,
  show_applicant_count: doc?.show_applicant_count ?? DEFAULTS.show_applicant_count,
  require_phone: doc?.require_phone ?? DEFAULTS.require_phone,
  require_resume: doc?.require_resume ?? DEFAULTS.require_resume,
  notify_hr_on_application: doc?.notify_hr_on_application ?? DEFAULTS.notify_hr_on_application,
});

export const careerSettingsService = {
  /** The saved settings, or the defaults until somebody saves; reading never writes. */
  async get(): Promise<CareerSettings> {
    return toSettings(await CareerSettingsModel.findOne({ singleton_key: CAREER_SETTINGS_KEY }).lean());
  },

  async update(input: Partial<CareerSettings>, userId: string): Promise<CareerSettings> {
    const doc = await CareerSettingsModel.findOneAndUpdate(
      { singleton_key: CAREER_SETTINGS_KEY },
      { $set: { ...input, updated_by: userId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    return toSettings(doc);
  },
};
