import {
  campaignAudienceKey,
  campaignChannelKey,
  campaignDeviceKey,
  campaignDeviceTypeKey,
  campaignEventSourceKey,
  campaignEventView,
  campaignOpenKeys,
  campaignPersonKey,
  campaignReasonKey,
  type CampaignCodeView,
} from './campaign-codes';
import { CRM_DASH } from './crm-lead-detail';

/**
 * One person's part in a marketing campaign: the facts it has, the furthest they got, and
 * everything they did in order. Shared by the portals (@duncit/campaign-history) and the
 * Duncit CRM app, so both tell the same story.
 */

type Time = string | null;

/** The `t` of the surface. */
export type CampaignTranslate = (key: string, options?: { count?: number; vars?: Record<string, string | number> }) => string;

/** How a surface writes a campaign: its own language, dates and money. */
export interface CampaignWords {
  t: CampaignTranslate;
  dateTime: (iso: string) => string;
  money: (amount: number) => string;
}

/** A person's row in a campaign, as the API answers it (the parts read here). */
export interface CampaignRecipientLike {
  person_type: string;
  address: string;
  status: string;
  /** Why they were left out. */
  reason_code?: string | null;
  /** What was said when it failed. */
  reason: string;
  sent_at?: Time;
  delivered_at?: Time;
  opened_at?: Time;
  open_count: number;
  clicked_at?: Time;
  click_count: number;
  replied_at?: Time;
  dismissed_at?: Time;
  unsubscribed_at?: Time;
  conversions: number;
  revenue: number;
  cost: number;
  created_at: string;
}

/** One thing somebody did, as the API answers it (the parts read here). */
export interface CampaignEventLike {
  id: string;
  kind: string;
  /** Where it was learned from. */
  source: string;
  at: string;
  url: string;
  platform: string;
  device_type: string;
  os: string;
  browser: string;
  country: string;
  region: string;
  city: string;
}

/* ── Facts ──────────────────────────────────────────────────────── */

export interface CampaignFact {
  id: string;
  labelKey: string;
  /** How the value reads: as it is, a copy key, a time, a count or an amount. */
  kind: 'text' | 'label' | 'date' | 'count' | 'money';
  value: string | number | null;
}

interface FactRule {
  id: string;
  labelKey: string;
  kind: CampaignFact['kind'];
  read: (recipient: CampaignRecipientLike) => string | number | null | undefined;
  /** Said of everybody, even somebody who was left out. */
  always?: boolean;
  /** The channels it can happen on; every one when not given. */
  channels?: readonly string[];
}

/** What an address is, on a channel that writes to one. An app campaign reaches an account, which has none. */
const ADDRESS_KEYS = new Map([
  ['EMAIL', 'campaignHistory.fact.email'],
  ['WHATSAPP', 'campaignHistory.fact.number'],
]);
const ADDRESSED = [...ADDRESS_KEYS.keys()];

const rulesOf = (channel: string): readonly FactRule[] => {
  const open = campaignOpenKeys(channel);
  const address = ADDRESS_KEYS.get(channel);
  return [
    { id: 'address', labelKey: address ?? 'campaignHistory.fact.address', kind: 'text', read: (row) => row.address, always: Boolean(address), channels: ADDRESSED },
    { id: 'person', labelKey: 'campaignHistory.fact.person', kind: 'label', read: (row) => campaignPersonKey(row.person_type), always: true },
    { id: 'added', labelKey: 'campaignHistory.fact.added', kind: 'date', read: (row) => row.created_at, always: true },
    { id: 'sent', labelKey: 'campaignHistory.fact.sent', kind: 'date', read: (row) => row.sent_at },
    { id: 'delivered', labelKey: 'campaignHistory.fact.delivered', kind: 'date', read: (row) => row.delivered_at, channels: ['EMAIL', 'WHATSAPP', 'NOTIFICATION'] },
    { id: 'opened', labelKey: open.first, kind: 'date', read: (row) => row.opened_at },
    { id: 'opens', labelKey: open.count, kind: 'count', read: (row) => row.open_count },
    { id: 'clicked', labelKey: 'campaignHistory.fact.clicked', kind: 'date', read: (row) => row.clicked_at },
    { id: 'clicks', labelKey: 'campaignHistory.fact.clicks', kind: 'count', read: (row) => row.click_count },
    { id: 'replied', labelKey: 'campaignHistory.fact.replied', kind: 'date', read: (row) => row.replied_at, channels: ['WHATSAPP'] },
    { id: 'dismissed', labelKey: 'campaignHistory.fact.dismissed', kind: 'date', read: (row) => row.dismissed_at, channels: ['POPUP'] },
    { id: 'unsubscribed', labelKey: 'campaignHistory.fact.unsubscribed', kind: 'date', read: (row) => row.unsubscribed_at, channels: ['EMAIL', 'WHATSAPP'] },
    { id: 'conversions', labelKey: 'campaignHistory.fact.conversions', kind: 'count', read: (row) => row.conversions },
    { id: 'revenue', labelKey: 'campaignHistory.fact.revenue', kind: 'money', read: (row) => row.revenue },
    { id: 'cost', labelKey: 'campaignHistory.fact.cost', kind: 'money', read: (row) => row.cost, channels: ['WHATSAPP'] },
  ];
};

/**
 * The facts of one person's part in a campaign, in order. What the channel cannot do is left
 * out, and so is everything that could not happen to somebody it was never sent to; anything
 * that did happen is always said.
 */
export function campaignRecipientFacts(recipient: CampaignRecipientLike, channel: string): CampaignFact[] {
  const reached = recipient.status === 'SENT';
  const facts: CampaignFact[] = [];
  for (const rule of rulesOf(channel)) {
    const value = rule.read(recipient) || null;
    const possible = reached && (rule.channels?.includes(channel) ?? true);
    if (!rule.always && !possible && value === null) continue;
    const shown = rule.kind === 'count' || rule.kind === 'money' ? (value ?? 0) : value;
    facts.push({ id: rule.id, labelKey: rule.labelKey, kind: rule.kind, value: shown });
  }
  return facts;
}

/** A campaign itself, as a person's page reads it (the parts read here). */
export interface CampaignLike {
  description: string;
  audience: { kind: string; name: string };
  scheduled_at?: Time;
  started_at?: Time;
  sent_at?: Time;
  ends_at?: Time;
  created_by: string;
  error?: string | null;
}

/** What there is to say of the campaign itself: who it was for, when it ran and who made it. */
export function campaignAboutFacts(campaign: CampaignLike): CampaignFact[] {
  const { name, kind } = campaign.audience;
  const facts: CampaignFact[] = [
    // A saved list goes by its name; a ready-made audience by what it is.
    name
      ? { id: 'audience', labelKey: 'campaignHistory.about.audience', kind: 'text', value: name }
      : { id: 'audience', labelKey: 'campaignHistory.about.audience', kind: 'label', value: campaignAudienceKey(kind) },
    { id: 'scheduled', labelKey: 'campaignHistory.about.scheduled', kind: 'date', value: campaign.scheduled_at ?? null },
    { id: 'started', labelKey: 'campaignHistory.about.started', kind: 'date', value: campaign.started_at ?? null },
    { id: 'finished', labelKey: 'campaignHistory.about.finished', kind: 'date', value: campaign.sent_at ?? null },
    { id: 'ends', labelKey: 'campaignHistory.about.ends', kind: 'date', value: campaign.ends_at ?? null },
    { id: 'createdBy', labelKey: 'campaignHistory.about.createdBy', kind: 'text', value: campaign.created_by },
    { id: 'description', labelKey: 'campaignHistory.about.description', kind: 'text', value: campaign.description },
    { id: 'problem', labelKey: 'campaignHistory.about.problem', kind: 'text', value: campaign.error ?? null },
  ];
  return facts.filter((fact) => Boolean(fact.value));
}

/** A fact's value in words, or the dash. */
export function campaignFactText(fact: CampaignFact, words: CampaignWords): string {
  if (fact.value === null) return CRM_DASH;
  if (fact.kind === 'label') return words.t(String(fact.value));
  if (fact.kind === 'date') return words.dateTime(String(fact.value)) || CRM_DASH;
  return fact.kind === 'money' ? words.money(Number(fact.value)) : String(fact.value);
}

/* ── How far they got ───────────────────────────────────────────── */

/** The furthest one person got with a campaign, or null when they did nothing with it. */
export function campaignOutcome(recipient: CampaignRecipientLike, channel: string): CampaignCodeView | null {
  // An email counts as delivered the moment it is sent, which says nothing new.
  const arrived = Boolean(recipient.delivered_at) && recipient.delivered_at !== recipient.sent_at;
  const steps: readonly (readonly [happened: boolean, view: CampaignCodeView])[] = [
    [Boolean(recipient.unsubscribed_at), campaignEventView('UNSUBSCRIBED')],
    [recipient.conversions > 0, { labelKey: 'campaignHistory.event.converted', tone: 'success' }],
    [Boolean(recipient.replied_at), campaignEventView('REPLIED')],
    [Boolean(recipient.clicked_at), campaignEventView('CLICKED')],
    [Boolean(recipient.dismissed_at), campaignEventView('DISMISSED')],
    [Boolean(recipient.opened_at), campaignEventView('OPENED', channel)],
    [arrived, campaignEventView('DELIVERED')],
  ];
  return steps.find(([happened]) => happened)?.[1] ?? null;
}

/** Why it did not reach somebody, in words; empty when nothing was recorded. */
const reasonText = (recipient: CampaignRecipientLike, t: CampaignTranslate): string => {
  const key = campaignReasonKey(recipient.reason_code);
  return key ? t(key) : recipient.reason;
};

export interface CampaignNotice {
  tone: 'warning' | 'error' | 'info';
  text: string;
}

/** What to say first of somebody a campaign did not reach, or has not reached yet. */
export function campaignNotice(recipient: CampaignRecipientLike, t: CampaignTranslate): CampaignNotice | null {
  const reason = reasonText(recipient, t);
  switch (recipient.status) {
    case 'SKIPPED':
      return { tone: 'warning', text: t('campaignHistory.detail.leftOut', { vars: { reason: reason || t('campaignHistory.unknown') } }) };
    case 'FAILED':
      return { tone: 'error', text: reason ? t('campaignHistory.detail.failed', { vars: { reason } }) : t('campaignHistory.detail.failedNoReason') };
    case 'PENDING':
    case 'SENDING':
      return { tone: 'info', text: t('campaignHistory.detail.waiting') };
    default:
      return null;
  }
}

/** A campaign's one line in the list: the channel, when, why not, and how often it was opened and clicked. */
export function campaignRowLine(recipient: CampaignRecipientLike, channel: string, { t, dateTime }: CampaignWords): string {
  const parts = [
    t(campaignChannelKey(channel)),
    dateTime(recipient.sent_at || recipient.created_at),
    recipient.status === 'SKIPPED' ? reasonText(recipient, t) : '',
    recipient.open_count > 0 ? t(campaignOpenKeys(channel).times, { count: recipient.open_count }) : '',
    recipient.click_count > 0 ? t('campaignHistory.clickedTimes', { count: recipient.click_count }) : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

/* ── The figures over the list ──────────────────────────────────── */

/** A person's campaigns in a few figures, as the API answers them (the parts read here). */
export interface CampaignSummaryLike {
  campaigns: number;
  sent: number;
  opened: number;
  clicked: number;
  unsubscribed: number;
  conversions: number;
  revenue: number;
  last_at?: Time;
}

export interface CampaignTile {
  id: 'campaigns' | 'opened' | 'clicked' | 'unsubscribed' | 'conversions' | 'revenue' | 'last';
  label: string;
  value: string;
  /** A second line; empty when there is nothing to add. */
  hint: string;
}

/** The figures over a person's campaigns, in order, as their surface writes them. */
export function campaignSummaryTiles(summary: CampaignSummaryLike, { t, dateTime, money }: CampaignWords): CampaignTile[] {
  // A share of nothing is no figure.
  const ofSent = (part: number): string =>
    summary.sent > 0 ? t('campaignHistory.summary.ofSent', { vars: { percent: Math.round((part / summary.sent) * 100) } }) : '';
  return [
    { id: 'campaigns', label: t('campaignHistory.summary.campaigns'), value: String(summary.campaigns), hint: t('campaignHistory.summary.sentCount', { vars: { count: summary.sent } }) },
    { id: 'opened', label: t('campaignHistory.summary.opened'), value: String(summary.opened), hint: ofSent(summary.opened) },
    { id: 'clicked', label: t('campaignHistory.summary.clicked'), value: String(summary.clicked), hint: ofSent(summary.clicked) },
    { id: 'unsubscribed', label: t('campaignHistory.summary.unsubscribed'), value: String(summary.unsubscribed), hint: '' },
    { id: 'conversions', label: t('campaignHistory.summary.conversions'), value: String(summary.conversions), hint: '' },
    { id: 'revenue', label: t('campaignHistory.summary.revenue'), value: money(summary.revenue), hint: '' },
    { id: 'last', label: t('campaignHistory.summary.last'), value: summary.last_at ? dateTime(summary.last_at) : CRM_DASH, hint: '' },
  ];
}

/* ── Everything they did ────────────────────────────────────────── */

export interface CampaignStoryItem<E extends CampaignEventLike = CampaignEventLike> {
  id: string;
  /** SENT, or the kind of the event. */
  kind: string;
  view: CampaignCodeView;
  at: string;
  /** What was recorded with it; null when only its time is known. */
  event: E | null;
}

const SENT_VIEW: CampaignCodeView = { labelKey: 'campaignHistory.event.sent', tone: 'default' };

/** The step of each kind: opening a message and seeing a popup are the same one. */
const STEP: Readonly<Record<string, number>> = { SENT: 0, DELIVERED: 1, OPENED: 2, VIEWED: 2, CLICKED: 3, REPLIED: 4, DISMISSED: 5, UNSUBSCRIBED: 6 };
const LAST_STEP = 7;
const stepOf = (kind: string): number => STEP[kind] ?? LAST_STEP;

/** The times the person's own row keeps: the first of each step. */
const firstTimes = (recipient: CampaignRecipientLike): readonly (readonly [kind: string, at: Time | undefined])[] => [
  ['SENT', recipient.sent_at],
  ['DELIVERED', recipient.delivered_at],
  ['OPENED', recipient.opened_at],
  ['CLICKED', recipient.clicked_at],
  ['REPLIED', recipient.replied_at],
  ['DISMISSED', recipient.dismissed_at],
  ['UNSUBSCRIBED', recipient.unsubscribed_at],
];

/**
 * Everything that happened between a campaign and one person, oldest first: each event, plus
 * the steps only their row remembers (it was sent, or was opened before events were kept).
 */
export function campaignStory<E extends CampaignEventLike>(recipient: CampaignRecipientLike, events: readonly E[], channel: string): CampaignStoryItem<E>[] {
  const told = new Set(events.map((event) => stepOf(event.kind)));
  const viewOf = (kind: string): CampaignCodeView => (kind === 'SENT' ? SENT_VIEW : campaignEventView(kind, channel));
  const items: CampaignStoryItem<E>[] = events.map((event) => ({ id: event.id, kind: event.kind, view: viewOf(event.kind), at: event.at, event }));
  for (const [kind, at] of firstTimes(recipient)) {
    if (at && !told.has(stepOf(kind))) items.push({ id: kind, kind, view: viewOf(kind), at, event: null });
  }
  return items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || stepOf(a.kind) - stepOf(b.kind));
}

export interface CampaignClickedLink {
  url: string;
  clicks: number;
  last_at: string;
}

/** The links somebody followed, in the order they first did, each with how often and when last. */
export function campaignClickedLinks(events: readonly CampaignEventLike[]): CampaignClickedLink[] {
  const links = new Map<string, CampaignClickedLink>();
  for (const { kind, url, at } of events) {
    if (kind !== 'CLICKED' || !url) continue;
    const known = links.get(url);
    const later = known && known.last_at > at ? known.last_at : at;
    links.set(url, { url, clicks: (known?.clicks ?? 0) + 1, last_at: later });
  }
  return [...links.values()];
}

/** What the server records when it could not tell. */
const NOT_KNOWN = 'Unknown';
const known = (value: string): string => (value === NOT_KNOWN ? '' : value);
const translated = (key: string | null, t: (key: string) => string): string => (key ? t(key) : '');

/** What it was done on, e.g. "Phone · Android · Chrome"; empty when nothing is known. */
export function campaignEventDevice(event: CampaignEventLike, t: (key: string) => string): string {
  const parts = [
    translated(campaignDeviceKey(event.platform), t),
    translated(campaignDeviceTypeKey(event.device_type), t),
    known(event.os),
    known(event.browser),
  ];
  return [...new Set(parts.filter(Boolean))].join(' · ');
}

/** Where it was done, e.g. "Pune, MH, IN"; empty when that is not known. */
export const campaignEventPlace = (event: CampaignEventLike): string => [event.city, event.region, event.country].filter(Boolean).join(', ');

/** How it is known, e.g. "Known from the open pixel"; empty for a link somebody followed, which goes without saying, and when it is not known. */
export function campaignEventSource(event: CampaignEventLike, t: CampaignTranslate): string {
  const key = event.source === 'LINK' ? null : campaignEventSourceKey(event.source);
  return key ? t('campaignHistory.source.from', { vars: { source: t(key) } }) : '';
}
