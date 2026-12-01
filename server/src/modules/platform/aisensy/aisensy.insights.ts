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
  /** Meta's messaging limit for the number, e.g. TIER_1K. */
  tier: string;
  /** How many people the tier lets a campaign reach in a day; null when there is no limit, or none is known. */
  daily_limit: number | null;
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

const TIER_LIMIT: Readonly<Record<string, number>> = { '50': 50, '250': 250, '1K': 1_000, '2K': 2_000, '10K': 10_000, '100K': 100_000 };

/** The people a tier such as TIER_10K lets one number start a conversation with in a day. */
export function tierLimit(tier: string): number | null {
  const size = tier.toUpperCase().replace(/^TIER_?/, '');
  return TIER_LIMIT[size] ?? (/^\d+$/.test(size) ? Number(size) : null);
}

export async function aisensyWallet(): Promise<AisensyWallet> {
  const raw = rowOf(await projectRequest(''));
  const row = isRow(raw.data) ? raw.data : raw;
  const tier = text(row.wa_messaging_tier);
  return {
    balance: Math.round((amount(row.credit) / CREDIT_UNIT) * 100) / 100,
    currency: text(row.billing_currency) || 'INR',
    tier,
    daily_limit: tierLimit(tier),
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

const contactOf = (row: Row): AisensyContactOutcome => ({
  number: text(row.userNumber).replaceAll(/\D/g, ''),
  sent_at: moment(row.sentAt),
  delivered_at: moment(row.deliveredAt),
  read_at: moment(row.readAt),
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
  category: RateCategory;
  messages: number;
  credit: number;
}

const USAGE: readonly [RateCategory, string, string][] = [
  ['MARKETING', 'mcCount', 'mcCreditUsage'],
  ['UTILITY', 'ucCount', 'ucCreditUsage'],
  ['AUTHENTICATION', 'acCount', 'acCreditUsage'],
  ['SERVICE', 'scCount', 'scCreditUsage'],
];

/** What one campaign's messages were billed in a window, by kind. A kind with none is left out. */
export async function campaignUsage(campaignId: string, from: Date, to: Date): Promise<CategoryUsage[]> {
  const answer = rowOf(
    await projectRequest(`campaign/analytics/${encodeURIComponent(campaignId)}`, { startDate: from.toISOString(), endDate: to.toISOString() })
  );
  const days = rowsOf(answer.chats);
  return USAGE.map(([category, count, credit]) => ({
    category,
    messages: days.reduce((sum, day) => sum + amount(day[count]), 0),
    credit: days.reduce((sum, day) => sum + amount(day[credit]), 0) / CREDIT_UNIT,
  })).filter((usage) => usage.messages > 0);
}
