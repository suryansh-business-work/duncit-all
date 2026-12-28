import { logs } from '@observability/log';
import { dailyLimit } from '@modules/platform/whatsapp/messagingLimit';
import { projectRequest } from './aisensy.project';

/**
 * What AiSensy knows after a message was handed over: what is left in the
 * wallet, who a campaign was delivered to, read by and answered by, and what
 * each kind of message really cost. Read through the Project API
 * (aisensy.project.ts holds the credential and the rules of the transport).
 */

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const rowOf = (value: unknown): Row => (isRow(value) ? value : {});
const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : []);
const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
const amount = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

/** AiSensy keeps credit in hundred-thousandths of the billing currency. */
const CREDIT_UNIT = 100_000;

export interface AisensyWallet {
  balance: number;
  currency: string;
  /** The messaging tier, as AiSensy writes it. */
  tier: string;
  /** How many people a day the number may write to first, as AiSensy counts it; '' when it does not say. */
  template_limit: string;
  /** GREEN, YELLOW or RED. */
  quality: string;
  status: string;
  plan: string;
  plan_renews_on: string;
  active_users: number;
  active_users_quota: number;
  number: string;
  name: string;
}

/** The project's wallet, tier and number; `account` picks the AiSensy number (absent: the Tech-portal one). */
export async function aisensyWallet(account?: string | null): Promise<AisensyWallet> {
  const raw = rowOf(await projectRequest('', undefined, undefined, account));
  const row = isRow(raw.data) ? raw.data : raw;
  const tier = text(row.wa_messaging_tier);
  // The names of what AiSensy answered, not the values: enough to see whether it says the limit some other way.
  const limit = row.daily_template_limit;
  const template_limit = typeof dailyLimit(limit) === 'number' ? text(limit) : '';
  if (tier && !template_limit && dailyLimit(tier) === undefined) logs.server.warn('aisensy', 'messagingTier', { msg: 'AiSensy names a tier that is not one of Meta’s', tier, fields: Object.keys(row) });
  return {
    balance: Math.round((amount(row.credit) / CREDIT_UNIT) * 100) / 100,
    currency: text(row.billing_currency) || 'INR',
    tier,
    template_limit,
    quality: text(row.wa_quality_rating),
    status: text(row.status),
    plan: text(row.active_plan),
    plan_renews_on: text(row.plan_renewal_on),
    active_users: amount(row.mau_usage),
    active_users_quota: amount(row.mau_quota),
    number: text(row.wa_number),
    name: text(row.wa_display_name),
  };
}

/** What AiSensy can say happened to a campaign's message. */
export const AISENSY_OUTCOMES = ['DELIVERED', 'READ', 'REPLIED', 'CLICKED', 'FAILED'] as const;
export type AisensyOutcome = (typeof AISENSY_OUTCOMES)[number];

export interface AisensyContactOutcome {
  /** Country code and number, digits only. */
  number: string;
  sent_at: Date | null;
  delivered_at: Date | null;
  read_at: Date | null;
  failed_at: Date | null;
  /** Meta's error code for a failed message; '' when the report carries none. */
  failure_code: string;
  /** AiSensy's own words for a failed message, when its report carries any. */
  failure_reason: string;
}

const moment = (value: unknown): Date | null => {
  const date = new Date(text(value));
  return text(value) && !Number.isNaN(date.getTime()) ? date : null;
};

const PAGE = 1_000;
/** A backstop: fifty pages is fifty thousand people. */
const MAX_PAGES = 50;

const query = (params: Record<string, string>): string => new URLSearchParams(params).toString();

/** One page of it and, up to the backstop, the pages after it. */
async function pagesFrom(path: string, params: Record<string, string>, after: string, left: number): Promise<Row[]> {
  const answer = rowOf(await projectRequest(`${path}?${query(after ? { ...params, after } : params)}`));
  const rows = rowsOf(answer.data);
  const next = text(rowOf(rowOf(answer.paging).cursors).after);
  const isLast = left === 1 || rows.length < PAGE || !next || next === after;
  return isLast ? rows : [...rows, ...(await pagesFrom(path, params, next, left - 1))];
}

/** Why WhatsApp refused it: Meta's own error, which AiSensy relays as `failurePayload`, or whichever older field holds it. */
function reasonOf(row: Row): string {
  const failure = rowOf(row.failurePayload);
  const said = [failure.reason, failure.message, rowOf(failure.error_data).details, row.failureReason, row.failedReason, row.failure_reason, row.reason];
  return said.map(text).find(Boolean) ?? '';
}

const contactOf = (row: Row): AisensyContactOutcome => ({
  number: text(row.userNumber).replaceAll(/\D/g, ''),
  sent_at: moment(row.sentAt),
  delivered_at: moment(row.deliveredAt),
  read_at: moment(row.readAt),
  failed_at: moment(row.failedAt),
  failure_code: text(rowOf(row.failurePayload).code),
  failure_reason: reasonOf(row),
});

/** Everybody one outcome happened to, of one AiSensy campaign, in a window. */
export async function campaignOutcome(campaignId: string, outcome: AisensyOutcome, from: Date, to: Date): Promise<AisensyContactOutcome[]> {
  const window = { category: outcome, startDate: from.toISOString(), endDate: to.toISOString(), limit: String(PAGE) };
  const rows = await pagesFrom(`campaign/audience/${encodeURIComponent(campaignId)}`, window, '', MAX_PAGES);
  return rows.map((row) => contactOf(row)).filter((contact) => contact.number);
}

export type RateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | 'SERVICE';

/** How many messages of one kind were billed, and for how much. */
export interface CategoryUsage {
  /** '' when AiSensy billed them without a kind and the template's is not known. */
  category: RateCategory | '';
  messages: number;
  credit: number;
}

/** What messages to one country were billed. */
export interface CountryUsage {
  /** The dialling code, digits only. */
  code: string;
  messages: number;
  credit: number;
}

export interface CampaignBill {
  /** Messages billed one by one, which is how WhatsApp bills a template now. */
  messages: number;
  credit: number;
  countries: CountryUsage[];
  /** What the older bill, by conversation, holds for each kind. A kind with none is left out. */
  conversations: CategoryUsage[];
}

const CONVERSATIONS: readonly [RateCategory, string, string][] = [
  ['MARKETING', 'mcCount', 'mcCreditUsage'],
  ['UTILITY', 'ucCount', 'ucCreditUsage'],
  ['AUTHENTICATION', 'acCount', 'acCreditUsage'],
  ['SERVICE', 'scCount', 'scCreditUsage'],
];

const DIALLING_CODE = /^\d{1,4}$/;

/** The days' messages and credit by country, one row for each dialling code. */
function byCountry(days: readonly Row[]): CountryUsage[] {
  const totals = new Map<string, CountryUsage>();
  for (const [code, value] of days.flatMap((day) => Object.entries(rowOf(day.templateCreditUsedCountryWise)))) {
    const { count, amount: credit } = rowOf(value);
    const known = totals.get(code) ?? { code, messages: 0, credit: 0 };
    totals.set(code, { code, messages: known.messages + amount(count), credit: known.credit + amount(credit) / CREDIT_UNIT });
  }
  return [...totals.values()].filter(({ code, messages }) => DIALLING_CODE.test(code) && messages > 0);
}

/** What AiSensy took from the wallet for one campaign's messages in a window. */
export async function campaignBill(campaignId: string, from: Date, to: Date): Promise<CampaignBill> {
  const answer = rowOf(
    await projectRequest(`campaign/analytics/${encodeURIComponent(campaignId)}`, { startDate: from.toISOString(), endDate: to.toISOString() })
  );
  const days = rowsOf(answer.chats);
  const sum = (field: string) => days.reduce((total, day) => total + amount(day[field]), 0);
  return {
    messages: sum('templateMessagesCount'),
    credit: sum('templateCreditUsedCount') / CREDIT_UNIT,
    countries: byCountry(days),
    conversations: CONVERSATIONS.map(([category, count, credit]) => ({ category, messages: sum(count), credit: sum(credit) / CREDIT_UNIT })).filter(
      (usage) => usage.messages > 0
    ),
  };
}

/**
 * What one campaign's messages were billed in a window, by kind. A message
 * billed by itself carries no kind, so it is its template's: `category`.
 */
export async function campaignUsage(campaignId: string, from: Date, to: Date, category: RateCategory | ''): Promise<CategoryUsage[]> {
  const { messages, credit, conversations } = await campaignBill(campaignId, from, to);
  return messages > 0 ? [{ category, messages, credit }] : conversations;
}
