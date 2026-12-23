import { z } from 'zod';
import type { ReputationT } from '../../copy';
import type { ReputationSettings } from '../../reputation.documents';
import { REPLY_STYLES } from '../../reputation.rules';

/** The server's settings rules: a place id up to 200 characters (its shape is checked there), a brand voice up to 300. */
export const PLACE_ID_MAX = 200;
export const BRAND_VOICE_MAX = 300;

/** The venue's Reviews & ratings settings: the Google place its QR opens, its AI switch and voice, the default tone, complaints. */
export const makeReputationSettingsSchema = (t: ReputationT) =>
  z.object({
    google_place_id: z.string().trim().max(PLACE_ID_MAX, t('venueReputation.settings.placeIdInvalid')),
    ai_enabled: z.boolean(),
    brand_voice: z.string().trim().max(BRAND_VOICE_MAX, t('venueReputation.settings.brandVoiceTooLong', { vars: { max: BRAND_VOICE_MAX } })),
    reply_style: z.enum(REPLY_STYLES),
    complaints_enabled: z.boolean(),
  });

export type ReputationSettingsValues = z.infer<ReturnType<typeof makeReputationSettingsSchema>>;

/** The form opens on what the server holds. */
export const settingsDefaults = (settings: ReputationSettings): ReputationSettingsValues => ({
  google_place_id: settings.google_place_id,
  ai_enabled: settings.ai_enabled,
  brand_voice: settings.brand_voice,
  reply_style: settings.reply_style,
  complaints_enabled: settings.complaints_enabled,
});
