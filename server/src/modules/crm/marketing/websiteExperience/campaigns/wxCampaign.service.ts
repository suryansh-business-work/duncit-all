import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { badInput, WxIssues } from '../shared/wx.errors';
import { claimOf } from '../shared/wx.live';
import type { CampaignContent, WxActor } from '../shared/wx.types';
import { checkContent, conflictsWithLive, refuseConflicts } from '../shared/wx.publish';
import {
  amendRecord,
  createRecord,
  deleteDraft,
  findRecord,
  moveRecord,
  publishRecord,
  restoreRecord,
  saveRecord,
  versionOf,
  type RecordKind,
} from '../shared/wx.records';
import type { LiveWindow } from '../shared/wx.schedule';
import { statusCondition } from '../shared/wx.status';
import { BLANK_CAMPAIGN, readCampaign, utmFrom, type CampaignInput } from './wxCampaign.content';
import { WxCampaignModel, type WxCampaignDoc } from './wxCampaign.model';
import { campaignTemplate } from './wxCampaign.templates';

/** A campaign's one window. A campaign that runs already keeps its start when it is published again. */
function windowsOf(content: CampaignContent, live: readonly LiveWindow[], now: Date): LiveWindow[] {
  const running = live[0]?.starts_at;
  const starts_at = content.starts_at ?? (running && running < now ? running : now);
  return [{ starts_at, ends_at: content.ends_at }];
}

export const CAMPAIGNS: RecordKind<CampaignContent> = {
  kind: 'CAMPAIGN',
  what: 'website campaign',
  model: WxCampaignModel,
  subject: (content) => content.objective,
  windows: windowsOf,
  checkPublish: (record, content, issues) => checkContent(CAMPAIGNS, record, content, issues),
};

export const CAMPAIGN_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description'],
  sortFields: { name: 'name', objective: 'subject', updated_at: 'updated_at', created_at: 'created_at', published_at: 'published_at', priority: 'content.priority' },
  filterFields: {
    sites: { type: 'enum' },
    objective: { type: 'enum', path: 'subject' },
    component_type: { type: 'enum', path: 'component_types' },
    updated_at: { type: 'date' },
    created_at: { type: 'date' },
    starts_at: { type: 'date', path: 'live_windows.starts_at' },
  },
  defaultSort: { updated_at: -1 },
};

const claimOfCampaign = (id: string, content: CampaignContent, windows: readonly LiveWindow[]) => claimOf('CAMPAIGN', id, content, windows, new Date());

/**
 * The content that is about to go live: read again, so a rule that changed
 * since it was saved still holds, and checked against everything else live.
 */
async function readyToPublish(record: WxCampaignDoc, input: CampaignInput, accept: boolean): Promise<CampaignContent> {
  const issues = new WxIssues();
  const content = await readCampaign(input, record.content, issues);
  await checkContent(CAMPAIGNS, record, content, issues);
  issues.refuseAny();
  const windows = windowsOf(content, record.state === 'LIVE' ? record.live_windows : [], new Date());
  await refuseConflicts(claimOfCampaign(String(record._id), content, windows), accept);
  return content;
}

export const websiteCampaignService = {
  async table(query?: TableQueryInput | null) {
    const { docs, ...page } = await runTableQuery<WxCampaignDoc>(WxCampaignModel, statusCondition(query, new Date()), query, CAMPAIGN_TABLE);
    return { rows: docs, ...page };
  },

  get: (id: string) => findRecord(CAMPAIGNS, id),

  async create(input: CampaignInput, templateKey: string | null, clientKey: string | null, actor: WxActor): Promise<WxCampaignDoc> {
    const issues = new WxIssues();
    const template = templateKey ? await campaignTemplate(templateKey) : null;
    if (templateKey && !template) issues.add('template', `There is no template called ${templateKey}.`);
    const name = input.name?.trim() || null;
    if (!name) issues.add('name', 'A campaign needs a name.');
    const start = template ? { ...BLANK_CAMPAIGN, objective: template.objective, sites: [...template.sites], goal: template.goal } : BLANK_CAMPAIGN;
    const content = await readCampaign({ ...input, name, components: input.components ?? template?.components }, start, issues);
    issues.refuseWrong();
    return createRecord(CAMPAIGNS, content, actor, clientKey?.trim() || null);
  },

  async update(id: string, expected: number, input: CampaignInput, actor: WxActor): Promise<WxCampaignDoc> {
    const issues = new WxIssues();
    const record = await findRecord(CAMPAIGNS, id);
    const content = await readCampaign(input, record.content, issues);
    issues.refuseWrong();
    return saveRecord(CAMPAIGNS, id, expected, content, actor);
  },

  async duplicate(id: string, name: string | null, actor: WxActor): Promise<WxCampaignDoc> {
    const issues = new WxIssues();
    const { content } = await findRecord(CAMPAIGNS, id);
    const title = name?.trim() || `${content.name} (copy)`.slice(0, 80);
    const components = content.components.map(({ id: _id, ...component }) => component);
    const copy = await readCampaign({ name: title, components, variants: [] }, { ...content, starts_at: null, ends_at: null, winner_variant: null, utm_campaign: utmFrom(title) }, issues);
    issues.refuseWrong();
    return createRecord(CAMPAIGNS, copy, actor, null, 'DUPLICATED');
  },

  /** Every mistake and every meeting, of a saved campaign or of one about to be. */
  async validate(id?: string | null, input?: CampaignInput | null) {
    const issues = new WxIssues();
    const record = id ? await findRecord(CAMPAIGNS, id) : null;
    const content = await readCampaign(input ?? {}, record?.content ?? BLANK_CAMPAIGN, issues);
    if (!content.name) issues.need('name', 'A campaign needs a name.');
    await checkContent(CAMPAIGNS, { _id: record?._id ?? null }, content, issues);
    const windows = windowsOf(content, record?.live_windows ?? [], new Date());
    const conflicts = await conflictsWithLive(claimOfCampaign(id ?? '', content, windows));
    const blocked = conflicts.some((conflict) => conflict.severity === 'BLOCKING');
    return { ok: issues.all.length === 0 && !blocked, issues: issues.all, conflicts };
  },

  async publish(id: string, expected: number, accept: boolean, actor: WxActor): Promise<WxCampaignDoc> {
    const record = await findRecord(CAMPAIGNS, id);
    const content = await readyToPublish(record, {}, accept);
    return publishRecord(CAMPAIGNS, { ...record, content }, expected, actor);
  },

  async schedule(id: string, expected: number, startsAt: string, endsAt: string | null, accept: boolean, actor: WxActor): Promise<WxCampaignDoc> {
    const start = new Date(startsAt).getTime();
    if (Number.isNaN(start) || start <= Date.now()) throw badInput('starts_at', 'Pick a start that is still ahead.');
    const record = await findRecord(CAMPAIGNS, id);
    const content = await readyToPublish(record, { starts_at: startsAt, ends_at: endsAt }, accept);
    const saved = await saveRecord(CAMPAIGNS, id, expected, content, actor);
    return publishRecord(CAMPAIGNS, saved, saved.version, actor);
  },

  pause: (id: string, expected: number, actor: WxActor) => moveRecord(CAMPAIGNS, id, expected, 'PAUSED', actor),
  resume: (id: string, expected: number, actor: WxActor) => moveRecord(CAMPAIGNS, id, expected, 'RESUMED', actor),
  archive: (id: string, expected: number, actor: WxActor) => moveRecord(CAMPAIGNS, id, expected, 'ARCHIVED', actor),

  async rollback(id: string, expected: number, toVersion: number, actor: WxActor): Promise<WxCampaignDoc> {
    const issues = new WxIssues();
    const record = await findRecord(CAMPAIGNS, id);
    const kept = await versionOf(id, toVersion);
    const content = await readCampaign({}, kept.content as unknown as CampaignContent, issues);
    issues.refuseWrong();
    return restoreRecord(CAMPAIGNS, record, expected, content, toVersion, issues, actor);
  },

  async setWinner(id: string, expected: number, variant: string | null, actor: WxActor): Promise<WxCampaignDoc> {
    const record = await findRecord(CAMPAIGNS, id);
    if (variant && !record.content.variants.some((one) => one.key === variant)) throw badInput('variant', `This campaign has no variant ${variant}.`);
    // The live copy may be an older one that has no such variant: it keeps its test.
    const pick = (content: CampaignContent): CampaignContent => (variant === null || content.variants.some((one) => one.key === variant) ? { ...content, winner_variant: variant } : content);
    return amendRecord(CAMPAIGNS, record, expected, pick, 'WINNER_PICKED', actor);
  },

  deleteDraft: (id: string, actor: WxActor) => deleteDraft(CAMPAIGNS, id, actor),
};
