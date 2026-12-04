import { CRM_AI_CALL_VOICES } from '@duncit/utils';

import { fallbackT } from '@/i18n/fallback';
import { aiCallVoiceOptions } from '../aiCallOptions';

/** The voices an AI Call offers, turn by turn (Twilio) or in real time (Vobiz). */

const REALTIME = { voices: ['anushka', 'meera'], default_voice: 'anushka' };

describe('aiCallVoiceOptions', () => {
  it('offers the Servam list for a turn-by-turn call, whatever the real-time model offers', () => {
    const options = aiCallVoiceOptions(fallbackT, false, REALTIME);
    expect(options.map((o) => o.value)).toEqual(CRM_AI_CALL_VOICES.map((v) => v.value));
    expect(options[0]?.label).toBe('Default (Tech portal)');
    expect(options.find((o) => o.value === 'karun')?.label).toBe('Karun (male)');
  });

  it('offers the real-time model’s voices, the default named, for a real-time call', () => {
    expect(aiCallVoiceOptions(fallbackT, true, REALTIME)).toEqual([
      { value: '', label: 'Default (Anushka)' },
      { value: 'anushka', label: 'Anushka' },
      { value: 'meera', label: 'Meera' },
    ]);
  });

  it('offers only the default when the model’s voices are not known, unnamed when it has none', () => {
    expect(aiCallVoiceOptions(fallbackT, true, { voices: [], default_voice: '' })).toEqual([
      { value: '', label: 'Default (Tech portal)' },
    ]);
  });

  it('keeps the Servam list until the real-time options have loaded', () => {
    expect(aiCallVoiceOptions(fallbackT, true, null)).toHaveLength(CRM_AI_CALL_VOICES.length);
  });
});
