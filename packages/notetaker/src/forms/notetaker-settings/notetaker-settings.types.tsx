import type { NotetakerSettingsOutput, NotetakerSettingsValues, NotetakerStoredSettings } from '@duncit/forms/schemas';

/** The shared rule (@duncit/forms/schemas): the server's own bounds for every limit, a console's bot name, language, minutes sections and send rules, the consent line. */
export {
  NOTETAKER_DELIVERY_CHANNELS,
  NOTETAKER_DELIVERY_CONTENTS,
  NOTETAKER_DELIVERY_LIMITS,
  NOTETAKER_DELIVERY_SCHEDULES,
  NOTETAKER_DELIVERY_TRIGGERS,
  NOTETAKER_LANGUAGES,
  NOTETAKER_MOM_SECTIONS,
  NOTETAKER_NOTES_LANGUAGES,
  NOTETAKER_SETTINGS_BOUNDS,
  blankDeliveryRule,
  makeNotetakerSettingsSchema,
  toNotetakerSettingsValues,
  type NotetakerSettingsNumberField,
} from '@duncit/forms/schemas';

export type NotetakerSettingsFormValues = NotetakerSettingsValues;
/** Exactly `NotetakerSettingsInput`. */
export type NotetakerSettingsFormOutput = NotetakerSettingsOutput;

export interface NotetakerSettingsFormProps {
  settings: NotetakerStoredSettings;
  submitting?: boolean;
  onSubmit: (input: NotetakerSettingsFormOutput) => void | Promise<void>;
}
