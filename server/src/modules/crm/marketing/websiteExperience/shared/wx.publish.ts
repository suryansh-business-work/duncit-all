import { GraphQLError } from 'graphql';
import type { FilterQuery } from 'mongoose';
import { inSequence } from '@utils/in-sequence';
import { conflictsOf, type Claim, type WxConflict } from './wx.conflicts';
import type { WxIssues } from './wx.errors';
import { liveClaims, liveSet } from './wx.live';
import type { BaseContent, RecordKind } from './wx.records';
import { siteDef } from './wx.sites';
import type { WxRecord } from './wx.models';
import type { WxComponent } from './wx.types';

/** What both systems check before visitors see anything. */

function checkCountdown(component: WxComponent, index: number, now: Date, issues: WxIssues): void {
  const { countdown_to } = component.values;
  if (typeof countdown_to === 'string' && new Date(countdown_to) <= now) {
    issues.need(`components[${index}].values.countdown_to`, 'This moment has passed already.');
  }
}

/** No two live pages of one kind share an address on one website. */
async function checkSlugs<C extends BaseContent>(of: RecordKind<C>, record: Pick<WxRecord<C>, '_id'>, content: C, issues: WxIssues): Promise<void> {
  await inSequence(content.components, async (component, index) => {
    const slug = component.values.page_slug;
    if (component.placement !== 'PAGE' || !component.enabled || typeof slug !== 'string') return;
    const other = { _id: { $ne: record._id }, state: { $in: ['LIVE', 'PAUSED'] }, live_slug: slug, 'live.sites': { $in: content.sites } } as FilterQuery<WxRecord<C>>;
    const taken = await of.model.findOne(other).select('name').lean<{ name: string }>();
    if (taken) issues.need(`components[${index}].values.page_slug`, `"${taken.name}" already has a page at this address.`);
  });
}

export async function checkContent<C extends BaseContent>(of: RecordKind<C>, record: Pick<WxRecord<C>, '_id'>, content: C, issues: WxIssues): Promise<void> {
  const now = new Date();
  if (content.sites.length === 0) issues.need('sites', 'Pick at least one website.');
  if (!content.components.some((component) => component.enabled)) issues.need('components', 'Nothing would show: add a component, or turn one on.');
  content.components.forEach((component, index) => checkCountdown(component, index, now, issues));
  await checkSlugs(of, record, content, issues);
}

export async function conflictsWithLive(claim: Claim): Promise<WxConflict[]> {
  const now = new Date();
  return conflictsOf(claim, liveClaims(await liveSet(), now));
}

const line = (conflict: WxConflict): string => `${siteDef(conflict.site).name}: ${conflict.reason} ${conflict.suggestion}`;

/** Refuses what cannot run together, and warnings nobody has accepted yet. */
export async function refuseConflicts(claim: Claim, accepted: boolean): Promise<void> {
  const conflicts = await conflictsWithLive(claim);
  const open = accepted ? conflicts.filter((conflict) => conflict.severity === 'BLOCKING') : conflicts;
  if (open.length === 0) return;
  throw new GraphQLError([...new Set(open.map(line))].join('\n'), { extensions: { code: 'CONFLICTS', conflicts: open } });
}
