import {
  DEFAULT_PROVIDER,
  DEFAULT_TAKEOVER_HOURS,
  type AutomationFlowFields,
  type WhatsappProvider,
} from '../automation.model';

/**
 * The rules that decide which bot hears an incoming message — pure, so every
 * branch is tested without a database.
 *
 * A bot answers on the numbers it is switched on for. An AiSensy bot saved
 * before numbers existed lists none and answers on the main number, exactly as
 * it did; an OpenWA bot with no number answers nowhere. In test mode a bot
 * answers only its test numbers, so it can be tried on a live number without
 * reaching anyone else.
 */

/** The AiSensy main number and, for OpenWA, the first linked account: both are keyed `default`. */
export const DEFAULT_NUMBER = 'default';

type FlowSettings = Pick<AutomationFlowFields, 'provider' | 'numbers' | 'test_mode' | 'test_numbers' | 'takeover_hours'>;

export const providerOf = (flow: Pick<FlowSettings, 'provider'>): WhatsappProvider => flow.provider ?? DEFAULT_PROVIDER;

export function numbersOf(flow: Pick<FlowSettings, 'provider' | 'numbers'>): string[] {
  const numbers = (flow.numbers ?? []).filter(Boolean);
  if (numbers.length > 0) return numbers;
  return providerOf(flow) === 'AISENSY' ? [DEFAULT_NUMBER] : [];
}

export const servesNumber = (flow: Pick<FlowSettings, 'provider' | 'numbers'>, account: string): boolean =>
  numbersOf(flow).includes(account);

export const admitsSender = (flow: Pick<FlowSettings, 'test_mode' | 'test_numbers'>, from: string): boolean =>
  !flow.test_mode || (flow.test_numbers ?? []).includes(from);

export const takeoverHoursOf = (flow: Pick<FlowSettings, 'takeover_hours'>): number =>
  typeof flow.takeover_hours === 'number' ? flow.takeover_hours : DEFAULT_TAKEOVER_HOURS;

/**
 * The live run already talking with this person at this number. A run started
 * before providers existed carries neither field; it belongs to the AiSensy main
 * number, which is the only place it could have started.
 */
export function waitingRunFilter(provider: WhatsappProvider, account: string, contact: string): Record<string, unknown> {
  const legacy = provider === 'AISENSY' && account === DEFAULT_NUMBER;
  return {
    status: 'WAITING_REPLY',
    mode: 'LIVE',
    channel: 'WHATSAPP',
    contact_key: contact,
    provider: legacy ? { $in: [provider, null] } : provider,
    account_key: legacy ? { $in: [account, null, ''] } : account,
  };
}
