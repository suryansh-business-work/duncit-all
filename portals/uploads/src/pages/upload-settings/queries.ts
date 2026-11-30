import { gql } from '@apollo/client';
import type { UploadSettings, UploadSurface } from '@duncit/media-picker';

export { UPLOAD_SETTINGS } from '@duncit/media-picker';
export type { UploadCropPreset, UploadSettings, UploadSurface } from '@duncit/media-picker';

export const UPDATE_UPLOAD_SETTINGS = gql`
  mutation UpdateUploadSettings($surface: UploadSurface!, $input: UpdateUploadSettingInput!) {
    updateUploadSettings(surface: $surface, input: $input) {
      id
      surface
      max_image_mb
      max_video_mb
      allowed_image_formats
      allowed_video_formats
      image_compression_enabled
      image_quality
      image_max_dimension
      video_compression_enabled
      video_crf
      video_max_height
      ai_image_monitoring_enabled
      default_crop_key
      crop_presets {
        key
        label
        width
        height
        enabled
      }
      updated_at
    }
  }
`;

/** The saved row the mutation answers with — the same shape the page reads. */
export interface UpdateUploadSettingsData {
  updateUploadSettings: UploadSettings & { updated_at: string };
}

export interface UpdateUploadSettingsVars {
  surface: UploadSurface;
  input: Record<string, unknown>;
}

/**
 * Where each crop preset's resolution comes from (researched across the apps) —
 * shown as helper copy on the crop accordion. Copy keys, written out in full.
 */
export const PRESET_USAGE_NOTE_KEYS: Readonly<Record<string, string>> = {
  NO_CROP: 'uploads.settings.presetNotes.noCrop',
  RATIO_16_9: 'uploads.settings.presetNotes.ratio169',
  VERTICAL_9_16: 'uploads.settings.presetNotes.vertical916',
  POD_FEATURE: 'uploads.settings.presetNotes.podFeature',
  POD_MOMENT: 'uploads.settings.presetNotes.podMoment',
  PRODUCT: 'uploads.settings.presetNotes.product',
  VENUE_PHOTO: 'uploads.settings.presetNotes.venuePhoto',
  AVATAR: 'uploads.settings.presetNotes.avatar',
};
