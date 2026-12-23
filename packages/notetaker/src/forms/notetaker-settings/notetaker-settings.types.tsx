import type { NotetakerSettingsOutput, NotetakerSettingsValues, NotetakerStoredSettings } from '@duncit/forms/schemas';

/** The shared rule (@duncit/forms/schemas): the server's own bounds for every limit, a bot name per console, the consent line. */
export {
  NOTETAKER_LANGUAGES,
  NOTETAKER_SETTINGS_BOUNDS,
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
