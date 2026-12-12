import { Schema, model, type Document } from 'mongoose';

/** Website portal > Careers > Settings — one document for the careers pages. */
export interface ICareerSettings extends Document {
  singleton_key: string;
  /** Shown on every job page and mailed each new application. */
  hr_email: string;
  hr_name: string;
  hr_phone: string;
  /** ISO 3166-1 alpha-2 country the openings are in, for the job structured data. */
  country_code: string;
  /** How far ahead a new job's "apply by" is pre-filled; 0 leaves it open. */
  default_expiry_days: number;
  show_closed_jobs: boolean;
  show_applicant_count: boolean;
  require_phone: boolean;
  require_resume: boolean;
  notify_hr_on_application: boolean;
  updated_by: string;
  updated_at: Date;
}

export const CAREER_SETTINGS_KEY = 'careers';

const careerSettingsSchema = new Schema<ICareerSettings>(
  {
    singleton_key: { type: String, required: true, unique: true },
    hr_email: { type: String, default: '', trim: true, lowercase: true },
    hr_name: { type: String, default: '', trim: true },
    hr_phone: { type: String, default: '', trim: true },
    country_code: { type: String, default: 'IN', trim: true, uppercase: true },
    default_expiry_days: { type: Number, default: 30 },
    show_closed_jobs: { type: Boolean, default: false },
    show_applicant_count: { type: Boolean, default: false },
    require_phone: { type: Boolean, default: false },
    require_resume: { type: Boolean, default: false },
    notify_hr_on_application: { type: Boolean, default: true },
    updated_by: { type: String, default: '' },
  },
  { collection: 'careersettings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const CareerSettingsModel = model<ICareerSettings>('CareerSettings', careerSettingsSchema);
