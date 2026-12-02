import { GraphQLError } from 'graphql';
import type { ClickstreamScope } from '../analytics/clickstreamFilter';
import { abTesting, crmWorkflow, fraudIndicators, networkIntelligence, notificationEffectiveness, railPerformance } from './clickstreamSignals';

/**
 * The statistical signals in one shape — rows of key, a count, a second
 * count and a rate — so the console and the MCP tool read them the same way.
 * What each column means is in the signal's `note`.
 */

export const SIGNAL_KINDS = ['NETWORK', 'NOTIFICATIONS', 'CRM_WORKFLOW', 'AB_TESTS', 'RAILS', 'FRAUD'] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

interface Row {
  key: string;
  count: number;
  second: number;
  rate: number;
}

const BUILDERS: Readonly<Record<SignalKind, (scope: ClickstreamScope) => Promise<{ period: unknown; basis: string; note: string; rows: Row[] }>>> = {
  NETWORK: async (scope) => {
    const data = await networkIntelligence(scope);
    return { period: data.period, basis: 'OBSERVED', note: 'count = events, second = network failures, rate = failure rate', rows: data.networks.map((row) => ({ key: row.network, count: row.events, second: row.failures, rate: row.failure_rate })) };
  },
  NOTIFICATIONS: async (scope) => {
    const data = await notificationEffectiveness(scope);
    return {
      period: data.period,
      basis: 'OBSERVED',
      note: 'count = sessions opened from a notification, second = those that went on to open a pod or start a booking',
      rows: [{ key: 'notifications', count: data.sessions, second: data.sessions_with_engagement, rate: data.engagement_rate }],
    };
  },
  CRM_WORKFLOW: async (scope) => {
    const data = await crmWorkflow(scope);
    return { period: data.period, basis: 'OBSERVED', note: `${data.note} count = actions, second = people, rate = actions per person`, rows: data.actions.map((row) => ({ key: row.key, count: row.count, second: row.people, rate: row.per_person })) };
  },
  AB_TESTS: async (scope) => {
    const data = await abTesting(scope);
    return { period: data.period, basis: 'OBSERVED', note: 'count = sessions per variant, second = sessions with a booking started, rate = their share', rows: data.variants.map((row) => ({ key: row.flags, count: row.sessions, second: row.sessions_with_booking, rate: row.rate })) };
  },
  RAILS: async (scope) => {
    const data = await railPerformance(scope);
    return { period: data.period, basis: 'OBSERVED', note: 'count = items seen in the rail, second = items clicked, rate = click-through', rows: data.rails.map((row) => ({ key: row.rail, count: row.seen, second: row.clicks, rate: row.click_through_rate })) };
  },
  FRAUD: async (scope) => {
    const data = await fraudIndicators(scope);
    return {
      period: data.period,
      basis: data.basis,
      note: `${data.note} device rows: count = accounts on one device; session rows: rate = events per second`,
      rows: [
        ...data.shared_devices.map((row) => ({ key: `device:${row.device}`, count: row.accounts, second: 0, rate: 0 })),
        ...data.rapid_sessions.map((row) => ({ key: `session:${row.session_id}`, count: 0, second: 0, rate: row.events_per_second })),
      ],
    };
  },
};

export async function signalOf(kind: string, scope: ClickstreamScope) {
  if (!(SIGNAL_KINDS as readonly string[]).includes(kind)) {
    throw new GraphQLError(`kind must be one of ${SIGNAL_KINDS.join(', ')}.`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const built = await BUILDERS[kind as SignalKind](scope);
  return { ...built, kind };
}
