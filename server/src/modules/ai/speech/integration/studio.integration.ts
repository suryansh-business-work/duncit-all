import { registerSpeechIntegration } from './speech.integrations';

/** Files transcribed on request: the Tech portal's Studio and the MCP tools. Only the person who asked reads them. */
export const STUDIO = 'speech_studio';

registerSpeechIntegration({
  key: STUDIO,
  portal: 'tech',
  label: 'Transcription Studio',
  description: 'Recordings and uploaded files transcribed on request in Tech › Speech Intelligence or through an AI connector.',
  default_enabled: true,
  lane: 'BATCH',
  legacy_provider: null,
  ephemeral: false,
  read_roles: [],
});
