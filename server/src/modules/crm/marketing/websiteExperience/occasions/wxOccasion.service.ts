import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { badInput, WxIssues } from '../shared/wx.errors';
import { claimOf } from '../shared/wx.live';
import { checkContent, conflictsWithLive, refuseConflicts } from '../shared/wx.publish';
import { createRecord, deleteDraft, enableRecord, findRecord, moveRecord, publishRecord, restoreRecord, saveRecord, versionOf, type RecordKind } from '../shared/wx.records';
import { occasionWindows } from '../shared/wx.schedule';
import { statusCondition } from '../shared/wx.status';
import type { OccasionContent, WxActor } from '../shared/wx.types';
import { BLANK_OCCASION, readOccasion, type OccasionInput } from './wxOccasion.content';
import { WxOccasionModel, type WxOccasionDoc } from './wxOccasion.model';
import { occasionTemplate } from './wxOccasion.templates';

export const OCCASIONS: RecordKind<OccasionContent> = {
  kind: 'OCCASION',
  what: 'website occasion',
  model: WxOccasionModel,
  subject: (content) => content.occasion_type,
  windows: (content) => occasionWindows(content),
  checkPublish: (record, content, issues) => checkContent(OCCASIONS, record, content, issues),
};

export const OCCASION_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description'],
  sortFields: { name: 'name', occasion_type: 'subject', updated_at: 'updated_at', created_at: 'created_at', published_at: 'published_at', priority: 'content.priority' },
  filterFields: {
    sites: { type: 'enum' },
    occasion_type: { type: 'enum', path: 'subject' },
    component_type: { type: 'enum', path: 'component_types' },
    enabled: { type: 'boolean' },
    updated_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

const claimOfOccasion = (id: string, content: OccasionContent) => claimOf('OCCASION', id, content, occasionWindows(content), new Date());

/** The content that is about to go live: read again and checked against everything else live. */
async function readyToPublish(record: WxOccasionDoc, input: OccasionInput, accept: boolean): Promise<OccasionContent> {
  const issues = new WxIssues();
  const content = await readOccasion(input, record.content, issues);
  await checkContent(OCCASIONS, record, content, issues);
  issues.refuseAny();
  await refuseConflicts(claimOfOccasion(String(record._id), content), accept);
  return content;
}

export const websiteOccasionService = {
  async table(query?: TableQueryInput | null) {
    const { docs, ...page } = await runTableQuery<WxOccasionDoc>(WxOccasionModel, statusCondition(query, new Date()), query, OCCASION_TABLE);
    return { rows: docs, ...page };
  },

  get: (id: string) => findRecord(OCCASIONS, id),

  async create(input: OccasionInput, templateKey: string | null, clientKey: string | null, actor: WxActor): Promise<WxOccasionDoc> {
    const issues = new WxIssues();
    const template = templateKey ? occasionTemplate(templateKey) : null;
    if (templateKey && !template) issues.add('template', `There is no template called ${templateKey}.`);
    const name = input.name?.trim() || null;
    if (!name) issues.add('name', 'An occasion needs a name.');
    const start = template ? { ...BLANK_OCCASION, occasion_type: template.occasion_type } : BLANK_OCCASION;
    const content = await readOccasion({ ...input, name, components: input.components ?? template?.components }, start, issues);
    issues.refuseWrong();
    return createRecord(OCCASIONS, content, actor, clientKey?.trim() || null);
  },

  async update(id: string, expected: number, input: OccasionInput, actor: WxActor): Promise<WxOccasionDoc> {
    const issues = new WxIssues();
    const record = await findRecord(OCCASIONS, id);
    const content = await readOccasion(input, record.content, issues);
    issues.refuseWrong();
    return saveRecord(OCCASIONS, id, expected, content, actor);
  },

  async duplicate(id: string, name: string | null, actor: WxActor): Promise<WxOccasionDoc> {
    const issues = new WxIssues();
    const { content } = await findRecord(OCCASIONS, id);
    const components = content.components.map(({ id: _id, ...component }) => component);
    const title = name?.trim() || `${content.name} (copy)`.slice(0, 80);
    const copy = await readOccasion({ name: title, components }, { ...content, starts_at: null, ends_at: null, windows: [] }, issues);
    issues.refuseWrong();
    return createRecord(OCCASIONS, copy, actor, null, 'DUPLICATED');
  },

  async validate(id?: string | null, input?: OccasionInput | null) {
    const issues = new WxIssues();
    const record = id ? await findRecord(OCCASIONS, id) : null;
    const content = await readOccasion(input ?? {}, record?.content ?? BLANK_OCCASION, issues);
    if (!content.name) issues.need('name', 'An occasion needs a name.');
    await checkContent(OCCASIONS, { _id: record?._id ?? null }, content, issues);
    const conflicts = await conflictsWithLive(claimOfOccasion(id ?? '', content));
    const blocked = conflicts.some((conflict) => conflict.severity === 'BLOCKING');
    return { ok: issues.all.length === 0 && !blocked, issues: issues.all, conflicts };
  },

  async publish(id: string, expected: number, accept: boolean, actor: WxActor): Promise<WxOccasionDoc> {
    const record = await findRecord(OCCASIONS, id);
    const content = await readyToPublish(record, {}, accept);
    return publishRecord(OCCASIONS, { ...record, content }, expected, actor);
  },

  /** Sets one showing. An occasion with a list of dates keeps its list: those are changed in the list. */
  async schedule(id: string, expected: number, startsAt: string, endsAt: string, accept: boolean, actor: WxActor): Promise<WxOccasionDoc> {
    const record = await findRecord(OCCASIONS, id);
    if (record.content.recurrence === 'CUSTOM') throw badInput('starts_at', 'This occasion has a list of dates. Change its windows instead.');
    const content = await readyToPublish(record, { starts_at: startsAt, ends_at: endsAt }, accept);
    const saved = await saveRecord(OCCASIONS, id, expected, content, actor);
    return publishRecord(OCCASIONS, saved, saved.version, actor);
  },

  setEnabled: (id: string, expected: number, enabled: boolean, actor: WxActor) => enableRecord(OCCASIONS, id, expected, enabled, actor),
  pause: (id: string, expected: number, actor: WxActor) => moveRecord(OCCASIONS, id, expected, 'PAUSED', actor),
  resume: (id: string, expected: number, actor: WxActor) => moveRecord(OCCASIONS, id, expected, 'RESUMED', actor),
  archive: (id: string, expected: number, actor: WxActor) => moveRecord(OCCASIONS, id, expected, 'ARCHIVED', actor),

  async rollback(id: string, expected: number, toVersion: number, actor: WxActor): Promise<WxOccasionDoc> {
    const issues = new WxIssues();
    const record = await findRecord(OCCASIONS, id);
    const kept = await versionOf(id, toVersion);
    const content = await readOccasion({}, kept.content as unknown as OccasionContent, issues);
    issues.refuseWrong();
    return restoreRecord(OCCASIONS, record, expected, content, toVersion, issues, actor);
  },

  deleteDraft: (id: string, actor: WxActor) => deleteDraft(OCCASIONS, id, actor),
};
