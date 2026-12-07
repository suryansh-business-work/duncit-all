import { registerSpeechIntegration } from './speech.integrations';

/** Voice messages somebody is waiting on. Their words go to the screen that asked and are kept nowhere here. */
export const ASK_DUNCIT_VOICE = 'ask_duncit_voice';
export const INTEL_VOICE = 'intel_voice';
export const CHAT_VOICE = 'chat_voice';

registerSpeechIntegration({
  key: ASK_DUNCIT_VOICE,
  portal: 'mweb',
  label: 'Ask Duncit voice input',
  description: 'Voice messages to Ask Duncit in mWeb and the Duncit app.',
  default_enabled: true,
  lane: 'INTERACTIVE',
  legacy_provider: 'OPENAI',
  ephemeral: true,
  read_roles: [],
});

registerSpeechIntegration({
  key: INTEL_VOICE,
  portal: 'intel',
  label: 'Duncit Intel voice input',
  description: 'Questions spoken into the Duncit Intel microphone.',
  default_enabled: true,
  lane: 'INTERACTIVE',
  legacy_provider: 'OPENAI',
  ephemeral: true,
  read_roles: [],
});

registerSpeechIntegration({
  key: CHAT_VOICE,
  portal: 'portals',
  label: 'Portal chat voice input',
  description: 'Words spoken into a staff portal chat microphone in the Live + accuracy check mode.',
  default_enabled: true,
  lane: 'INTERACTIVE',
  legacy_provider: 'OPENAI',
  ephemeral: true,
  read_roles: [],
});
