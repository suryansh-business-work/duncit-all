import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import {
  carrierSettingsPath,
  costText,
  directionLabel,
  directionOptions,
  kindLabel,
  kindOptions,
  latencySummary,
  leadTypeOptions,
  levelLabel,
  levelOptions,
  levelTone,
  modeLabel,
  modeOptions,
  msText,
  orDash,
  percentText,
  providerLabel,
  providerOptions,
  purposeLabel,
  purposeOptions,
  statusOptions,
} from '../../src/pages/calls/labels';

const { t } = renderHook(() => useTranslation()).result.current;

describe('Calls labels', () => {
  it('names a call direction and an incoming number purpose, keeping values it does not know', () => {
    expect(directionLabel(t, 'INBOUND')).toBe('Incoming');
    expect(directionLabel(t, 'OUTBOUND')).toBe('Outgoing');
    expect(directionLabel(t, 'SIDEWAYS')).toBe('SIDEWAYS');
    expect(directionLabel(t, '')).toBe('—');
    expect(purposeLabel(t, 'crm_calls')).toBe('CRM calls');
    expect(purposeLabel(t, 'inbound_support')).toBe('Support line');
    expect(purposeLabel(t, 'ai_calls')).toBe('AI agent');
    expect(purposeLabel(t, 'custom')).toBe('custom');
    expect(purposeLabel(t, null)).toBe('—');
    expect(directionOptions(t)).toEqual([
      { value: 'INBOUND', label: 'Incoming' },
      { value: 'OUTBOUND', label: 'Outgoing' },
    ]);
    expect(purposeOptions(t).map((o) => o.value)).toEqual(['crm_calls', 'inbound_support', 'ai_calls']);
  });

  it('names a carrier in the CRM words, and a dash for none or an unknown one', () => {
    expect(providerLabel(t, 'VOBIZ')).toBe('Vobiz');
    expect(providerLabel(t, 'TWILIO')).toBe('Twilio');
    expect(providerLabel(t, null)).toBe('—');
    expect(providerLabel(t, 'SIM')).toBe('—');
  });

  it('marks a streamed AI call as real-time and keeps a mode it does not know', () => {
    expect(modeLabel(t, 'AI', 'REALTIME')).toBe('AI · Real-time');
    expect(modeLabel(t, 'AI', null)).toBe('AI');
    expect(modeLabel(t, 'PORTAL')).toBe('Portal');
    expect(modeLabel(t, 'DEVICE')).toBe('Phone SIM');
    expect(modeLabel(t, 'ROBOT')).toBe('ROBOT');
    expect(modeLabel(t, null)).toBe('—');
    expect(modeLabel(t, '')).toBe('—');
  });

  it('names event kinds and levels, falling back to the raw value', () => {
    expect(kindLabel(t, 'AI_TURN')).toBe('AI turn');
    expect(kindLabel(t, 'NEW_KIND')).toBe('NEW_KIND');
    expect(levelLabel(t, 'WARN')).toBe('Warning');
    expect(levelLabel(t, 'DEBUG')).toBe('DEBUG');
  });

  it('flags warnings and errors and leaves everything else plain', () => {
    expect(levelTone('WARN')).toBe('warning');
    expect(levelTone('ERROR')).toBe('error');
    expect(levelTone('INFO')).toBe('default');
    expect(levelTone('ANYTHING')).toBe('default');
  });

  it('shows a dash only for a missing value, never for zero', () => {
    expect(orDash(null)).toBe('—');
    expect(orDash(undefined)).toBe('—');
    expect(orDash('')).toBe('—');
    expect(orDash(0)).toBe('0');
    expect(orDash('NORMAL_CLEARING')).toBe('NORMAL_CLEARING');
  });

  it('formats a cost once the carrier reported one, and a dash until then', () => {
    expect(costText(1.25, 'INR')).toBe('₹1.25');
    expect(costText(null, 'INR')).toBe('—');
    expect(costText(2, '')).toBe('2.00');
  });

  it('rounds milliseconds and divides only by a non-zero whole', () => {
    expect(msText(t, 120.6)).toBe('121 ms');
    expect(msText(t, 0)).toBe('0 ms');
    expect(msText(t, null)).toBe('—');
    expect(percentText(1, 4)).toBe('25%');
    expect(percentText(2, 3)).toBe('67%');
    expect(percentText(0, 0)).toBe('—');
  });

  it('lists only the latency parts an AI turn measured', () => {
    expect(latencySummary(t, { stt_ms: 120, llm_first_token_ms: 340, tts_first_audio_ms: 210, total_ms: 700 })).toBe(
      'STT 120 ms · Model 340 ms · Voice 210 ms · Total 700 ms'
    );
    expect(latencySummary(t, { stt_ms: null, llm_first_token_ms: null, tts_first_audio_ms: null, total_ms: 650 })).toBe(
      'Total 650 ms'
    );
    expect(latencySummary(t, { stt_ms: null, llm_first_token_ms: null, tts_first_audio_ms: null, total_ms: null })).toBe('');
  });

  it('offers every filter value the server tables accept, in the readers words', () => {
    expect(statusOptions(t)).toContainEqual({ value: 'COMPLETED', label: 'Call over' });
    expect(statusOptions(t)).toHaveLength(7);
    expect(modeOptions(t).map((o) => o.value)).toEqual(['PORTAL', 'AI', 'DEVICE']);
    expect(leadTypeOptions(t)).toContainEqual({ value: 'VENUE_LEAD', label: 'Venue leads' });
    expect(kindOptions(t)).toHaveLength(9);
    expect(levelOptions(t).map((o) => o.label)).toEqual(['Info', 'Warning', 'Error']);
    expect(providerOptions(t)).toEqual([
      { value: 'TWILIO', label: 'Twilio' },
      { value: 'VOBIZ', label: 'Vobiz' },
    ]);
  });

  it('links to each carrier tab of Carrier Settings', () => {
    expect(carrierSettingsPath('vobiz')).toBe('/calls/settings?selectedtab=vobiz');
    expect(carrierSettingsPath('twilio')).toBe('/calls/settings?selectedtab=twilio');
  });
});
