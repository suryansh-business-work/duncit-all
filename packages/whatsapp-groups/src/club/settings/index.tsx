import type { ReactNode } from 'react';
import type { ClubWhatsappNav } from '../hub/nav';
import type { GroupChoice, WhatsappSettingsInput } from '../queries';
import type { SettingsFormInput } from './whatsapp-settings.types';

export { default as WhatsappSettingsForm } from './whatsapp-settings.form';
export { toSettingsForm, toSettingsInput, settingsSchema, groupKey, BLANK_DESTINATION, TRIGGERS, BATCH_WINDOWS } from './whatsapp-settings.types';
export type { SettingsForm, SettingsFormInput } from './whatsapp-settings.types';

export interface WhatsappSettingsFormProps {
  initial: SettingsFormInput;
  choices: readonly GroupChoice[];
  busy: boolean;
  onSave: (input: WhatsappSettingsInput) => Promise<void>;
  /** Set where the settings are a hub with pages. */
  nav?: ClubWhatsappNav;
  /** The hub's other rows, above Save. */
  extra?: ReactNode;
}
