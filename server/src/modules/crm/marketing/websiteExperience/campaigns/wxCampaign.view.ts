import { auditActorName } from '@utils/audit-actor';
import { readComponents } from '../shared/wx.component';
import { isoOrNull } from '../shared/wx.content';
import { WxIssues } from '../shared/wx.errors';
import { hasHistory } from '../shared/wx.records';
import { statusOf, within, type LiveWindow } from '../shared/wx.schedule';
import { countStatuses } from '../shared/wx.status';
import type { WxStatus } from '../shared/wx.types';
import { calendarEntry, inOrder } from '../shared/wx.view';
import { WxCampaignModel, type WxCampaignDoc } from './wxCampaign.model';
import type { CampaignTemplate } from './wxCampaign.templates';

/** A campaign as the API answers it. */
export function campaignView(record: WxCampaignDoc, now = new Date()) {
  const { content } = record;
  const [window] = record.live_windows;
  return {
    id: String(record._id),
    name: content.name,
    description: content.description,
    objective: content.objective,
    sites: content.sites,
    components: content.components,
    variants: content.variants,
    winner_variant: content.winner_variant,
    starts_at: isoOrNull(content.starts_at),
    ends_at: isoOrNull(content.ends_at),
    timezone: content.timezone,
    priority: content.priority,
    utm_campaign: content.utm_campaign,
    goal: content.goal,
    status: statusOf(record, now),
    version: record.version,
    live_version: record.live_version,
    has_unpublished_changes: record.live_version !== null && record.live_version !== record.version,
    live_starts_at: isoOrNull(window?.starts_at),
    live_ends_at: isoOrNull(window?.ends_at),
    has_history: () => hasHistory(String(record._id), record.published_at),
    created_by: () => auditActorName(record.created_by),
    created_at: isoOrNull(record.created_at),
    updated_by: () => auditActorName(record.updated_by),
    updated_at: isoOrNull(record.updated_at),
    published_at: isoOrNull(record.published_at),
  };
}

/** A template with its components filled in, the way they would be saved. */
export async function templateView(template: CampaignTemplate) {
  const components = await readComponents(template.components, template.sites, new WxIssues());
  return { ...template, components };
}

const SOON = 5;

const byStart = (a: WxCampaignDoc, b: WxCampaignDoc): number => a.live_windows[0].starts_at.getTime() - b.live_windows[0].starts_at.getTime();
const endOf = (record: WxCampaignDoc): number => record.live_windows[0]?.ends_at?.getTime() ?? Number.POSITIVE_INFINITY;

/** What is running, next and about to end. */
export async function campaignOverview(now = new Date()) {
  const records = await WxCampaignModel.find({}).lean<WxCampaignDoc[]>();
  const of = (status: WxStatus) => records.filter((record) => statusOf(record, now) === status);
  const active = of('ACTIVE');
  return {
    ...countStatuses(records.map((record) => statusOf(record, now))),
    running: [...active].sort((a, b) => byStart(b, a)).slice(0, SOON).map((record) => campaignView(record, now)),
    upcoming: of('SCHEDULED').sort(byStart).slice(0, SOON).map((record) => campaignView(record, now)),
    ending: active
      .filter((record) => Number.isFinite(endOf(record)))
      .sort((a, b) => endOf(a) - endOf(b))
      .slice(0, SOON)
      .map((record) => campaignView(record, now)),
  };
}

/** Every campaign that runs between two moments; a draft with dates is planned work and shows too. */
export async function campaignCalendar(from: Date, to: Date, now = new Date()) {
  const records = await WxCampaignModel.find({ state: { $ne: 'ARCHIVED' } }).lean<WxCampaignDoc[]>();
  const entries = records.flatMap((record) => {
    const { starts_at, ends_at } = record.content;
    const planned: LiveWindow[] = record.live_windows.length === 0 && starts_at ? [{ starts_at, ends_at }] : record.live_windows;
    return planned.filter((window) => within(window, from, to)).map((window) => calendarEntry(record, window, statusOf(record, now)));
  });
  return inOrder(entries);
}
