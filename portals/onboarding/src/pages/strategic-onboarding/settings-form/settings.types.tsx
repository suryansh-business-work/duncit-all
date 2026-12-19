import type { NearbySettingsValues } from '@duncit/forms/schemas';

/** The automatic update's rules are shared (@duncit/forms/schemas): the server refuses the same values. */
export { makeNearbySettingsSchema, NEARBY_EVERY_DAYS, type NearbySettingsValues } from '@duncit/forms/schemas';

/** Only what the form edits: the rest of the settings say how the runs went. */
export const toNearbySettingsForm = ({ auto_refresh, every_days, run_time, default_radius_km }: NearbySettingsValues): NearbySettingsValues => ({ auto_refresh, every_days, run_time, default_radius_km });
