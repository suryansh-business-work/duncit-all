import type { CallProviderSetup, CallSetup } from '@/api/call.gql';

/** One carrier as `crmCallSetup.providers` answers it: Twilio holds and turns, Vobiz streams in real time. */
export const carrier = (provider: 'TWILIO' | 'VOBIZ', over: Partial<CallProviderSetup> = {}): CallProviderSetup => ({
  provider,
  configured: true,
  missing: [],
  from_number: provider === 'TWILIO' ? '+14155550100' : '+918000000001',
  recording_enabled: true,
  live_transcription: provider === 'TWILIO',
  supports_hold: provider === 'TWILIO',
  realtime_ai: provider === 'VOBIZ',
  ...over,
});

/** Both carriers set up, Twilio the default. */
export const carrierSetup = (over: Partial<CallSetup> = {}): CallSetup => ({
  configured: true,
  missing: [],
  from_number: '+14155550100',
  agent_number: '+919800000000',
  agent_source: 'PROFILE',
  recording_enabled: true,
  live_transcription: true,
  can_configure: true,
  provider: 'TWILIO',
  providers: [carrier('TWILIO'), carrier('VOBIZ')],
  ...over,
});
