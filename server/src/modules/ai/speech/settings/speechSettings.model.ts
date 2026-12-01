import { Schema, model, type Document } from 'mongoose';
import type { SpeechSettings } from './speechSettings.defaults';

/** The one settings document of Speech Intelligence. A stored section replaces the code default; the rest stays. */
export interface ISpeechSettings extends Document {
  key: string;
  values: Partial<SpeechSettings>;
  revision: number;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
}

const speechSettingsSchema = new Schema<ISpeechSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    values: { type: Schema.Types.Mixed, default: {} },
    revision: { type: Number, default: 0 },
    updated_by: { type: String, default: '' },
  },
  { collection: 'speech_settings', minimize: false, timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SpeechSettingsModel = model<ISpeechSettings>('SpeechSettings', speechSettingsSchema);
