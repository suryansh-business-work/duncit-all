import { GraphQLError } from 'graphql';
import { isWhatsappDestination } from '@utils/phone';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { aisensyAccountExists } from '@modules/platform/aisensy/aisensy.accounts';
import {
  DEFAULT_PROVIDER,
  DEFAULT_TAKEOVER_HOURS,
  MAX_TAKEOVER_HOURS,
  type AutomationFlowFields,
  type WhatsappProvider,
} from '../automation.model';
import type { GraphIssue } from '../automation.graph';
import { DEFAULT_NUMBER, numbersOf, providerOf } from './bot.routing';

/**
 * A WhatsApp bot's own settings — which provider, which numbers, test mode and
 * takeover — checked before they are saved, and the issues that stop a bot from
 * going live. The same rules hold whether the change comes from the Agents
 * portal, the AI portal or an MCP tool, because all three save through here.
 */

export const MAX_TEST_NUMBERS = 20;
export const MAX_BOT_NUMBERS = 20;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export interface BotSettingsInput {
  provider?: WhatsappProvider | null;
  numbers?: string[] | null;
  test_mode?: boolean | null;
  test_numbers?: string[] | null;
  takeover_hours?: number | null;
}

type Existing = Pick<AutomationFlowFields, 'provider' | 'numbers' | 'test_mode' | 'test_numbers' | 'takeover_hours'> | null;

const unique = (values: string[]): string[] => [...new Set(values.map((value) => value.trim()).filter(Boolean))];

/** Every number must be one of the provider's: a linked OpenWA account, or an AiSensy number. */
export async function assertNumbersExist(provider: WhatsappProvider, numbers: string[]): Promise<void> {
  if (numbers.length > MAX_BOT_NUMBERS) throw badInput(`A bot runs on up to ${MAX_BOT_NUMBERS} numbers`);
  if (provider === 'OPENWA') {
    const found = await WaConnectionModel.find({ key: { $in: numbers } }).select('key').lean<{ key: string }[]>();
    const known = new Set(found.map((row) => row.key));
    const missing = numbers.filter((key) => !known.has(key));
    if (missing.length) throw badInput(`No linked OpenWA number "${missing[0]}" — link it in Numbers first`);
    return;
  }
  const exists = await Promise.all(numbers.map((key) => aisensyAccountExists(key)));
  const missing = numbers.find((_key, index) => !exists[index]);
  if (missing) throw badInput(`No AiSensy number "${missing}" — add it in Numbers first`);
}

function testNumbersOf(raw: string[]): string[] {
  const numbers = unique(raw.map((value) => value.replace(/^\+/, '')));
  if (numbers.length > MAX_TEST_NUMBERS) throw badInput(`Add up to ${MAX_TEST_NUMBERS} test numbers`);
  const bad = numbers.find((value) => !isWhatsappDestination(value));
  if (bad) throw badInput(`"${bad}" is not a WhatsApp number — use digits with the country code`);
  return numbers;
}

function takeoverOf(raw: number): number {
  if (!Number.isInteger(raw) || raw < 0 || raw > MAX_TAKEOVER_HOURS) {
    throw badInput(`Takeover lasts a whole number of hours from 0 to ${MAX_TAKEOVER_HOURS}`);
  }
  return raw;
}

/** The settings to store: what the input gives, checked; what it leaves out stays as it was. */
export async function botSettings(input: BotSettingsInput, existing: Existing): Promise<Required<Omit<BotSettingsInput, 'provider'>> & { provider: WhatsappProvider }> {
  const provider = input.provider ?? (existing ? providerOf(existing) : DEFAULT_PROVIDER);
  const numbers = input.numbers ? unique(input.numbers) : existing?.numbers ?? [];
  if (input.numbers) await assertNumbersExist(provider, numbers);
  return {
    provider,
    numbers,
    test_mode: input.test_mode ?? Boolean(existing?.test_mode),
    test_numbers: input.test_numbers ? testNumbersOf(input.test_numbers) : existing?.test_numbers ?? [],
    takeover_hours: takeoverOf(input.takeover_hours ?? existing?.takeover_hours ?? DEFAULT_TAKEOVER_HOURS),
  };
}

type IssueSource = Pick<AutomationFlowFields, 'channel' | 'provider' | 'numbers' | 'test_mode' | 'test_numbers'>;

/** What stops a bot from going live beyond its graph: nowhere to answer, or a test mode with nobody to test. */
export function botIssues(flow: IssueSource): GraphIssue[] {
  if (flow.channel !== 'WHATSAPP') return [];
  const issues: GraphIssue[] = [];
  if (!numbersOf(flow).length) issues.push({ node_id: null, message: 'Switch the bot on for at least one number' });
  if (flow.test_mode && !(flow.test_numbers ?? []).length) {
    issues.push({ node_id: null, message: 'Add a test number, or turn test mode off' });
  }
  return issues;
}

/** The number a test or a hand-started run talks through: the one asked for (if the bot has it), else its first. */
export async function testAccountOf(
  flow: Pick<AutomationFlowFields, 'channel' | 'provider' | 'numbers'>,
  asked?: string | null
): Promise<string> {
  if (flow.channel !== 'WHATSAPP') return '';
  const numbers = numbersOf(flow);
  if (asked) {
    await assertNumbersExist(providerOf(flow), [asked]);
    return asked;
  }
  return numbers[0] ?? DEFAULT_NUMBER;
}
