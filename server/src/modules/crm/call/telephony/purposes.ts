/**
 * What a carrier's voice application is FOR, and the server routes it uses.
 *
 * This registry is the single source of truth for webhook paths: the Tech
 * portal builds every URL it shows (and pushes to the carrier) from these
 * paths and the server's own base URL, so nobody types a full URL unless they
 * pick Override. A new purpose is one entry here plus its value in
 * {@link TELEPHONY_PURPOSES}; the portal lists purposes from the API.
 *
 * Outbound CRM and AI calls never use an application's URLs: each call hands
 * the carrier its own per-call URLs. An application's URLs answer calls that
 * come IN to the numbers attached to it.
 */

export const TELEPHONY_PURPOSES = ['crm_calls', 'ai_calls', 'inbound_support', 'custom'] as const;
export type TelephonyPurpose = (typeof TELEPHONY_PURPOSES)[number];

/** How an incoming call on the purpose's number is handled. */
export type InboundHandling = 'ROUTE_TO_AGENT' | 'SUPPORT_LINE' | 'AI_AGENT' | 'NONE';

export interface PurposePaths {
  answer: string;
  hangup: string;
  fallback: string;
}

export interface PurposeDef {
  purpose: TelephonyPurpose;
  label: string;
  description: string;
  inbound: InboundHandling;
  /** Null for `custom`: its URLs are typed (Override) because no server route serves it. */
  paths: PurposePaths | null;
  /** The purpose answers with a real-time audio stream (the AI agent). */
  streams: boolean;
}

const inboundPaths = (provider: string, purpose: TelephonyPurpose): PurposePaths => ({
  answer: `/${provider}/inbound/${purpose}/answer`,
  hangup: `/${provider}/inbound/${purpose}/hangup`,
  fallback: `/${provider}/inbound/${purpose}/fallback`,
});

const DEFS: Record<TelephonyPurpose, Omit<PurposeDef, 'purpose' | 'paths'> & { routed: boolean }> = {
  crm_calls: {
    label: 'CRM calls (direct)',
    description:
      'A lead calling the number reaches the agent who last called them, then the lead’s owner, then the shared Agent Phone, like a normal phone. The call shows in the CRM portal and app.',
    inbound: 'ROUTE_TO_AGENT',
    streams: false,
    routed: true,
  },
  ai_calls: {
    label: 'AI calls',
    description: 'The real-time AI agent answers callers on this number with the prompt picked for this application.',
    inbound: 'AI_AGENT',
    streams: true,
    routed: true,
  },
  inbound_support: {
    label: 'Support line',
    description: 'Callers reach the shared Agent Phone first; a known lead’s call is still logged on the lead.',
    inbound: 'SUPPORT_LINE',
    streams: false,
    routed: true,
  },
  custom: {
    label: 'Custom',
    description: 'URLs you type yourself (Override); the Duncit server does not answer these calls.',
    inbound: 'NONE',
    streams: false,
    routed: false,
  },
};

export const isTelephonyPurpose = (value: unknown): value is TelephonyPurpose =>
  typeof value === 'string' && (TELEPHONY_PURPOSES as readonly string[]).includes(value);

/** One purpose with its paths for a provider (`vobiz`). */
export function purposeDef(purpose: TelephonyPurpose, provider = 'vobiz'): PurposeDef {
  const { routed, ...def } = DEFS[purpose];
  return { purpose, ...def, paths: routed ? inboundPaths(provider, purpose) : null };
}

export const purposeDefs = (provider = 'vobiz'): PurposeDef[] => TELEPHONY_PURPOSES.map((p) => purposeDef(p, provider));

/** The full URL of a path on this server's public base. */
export const absoluteUrl = (baseUrl: string, path: string): string => `${baseUrl.replace(/\/$/, '')}${path}`;
