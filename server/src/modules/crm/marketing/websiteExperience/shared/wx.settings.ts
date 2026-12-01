import { logs } from '@observability/log';
import { auditActorName } from '@utils/audit-actor';
import { WxIssues } from './wx.errors';
import { forgetLive } from './wx.live';
import { writeLog } from './wx.log';
import { WxSettingsModel, type WxSettingsDoc, type WxSwitchDoc } from './wx.models';
import type { WxActor, WxKind, WxSafeguards } from './wx.types';

/** The two emergency switches, and how often visitors may be interrupted. */

const KEY = 'website_experience';
const REASON = { min: 3, max: 300 } as const;
export const SAFEGUARD_LIMITS = { cooldown: { min: 0, max: 600 }, intrusive: { min: 0, max: 10 } } as const;

export const settingsDoc = (): Promise<WxSettingsDoc> =>
  WxSettingsModel.findOneAndUpdate({ singleton_key: KEY }, { $setOnInsert: { singleton_key: KEY } }, { new: true, upsert: true }).lean<WxSettingsDoc>().orFail().exec();

const fieldOf = (kind: WxKind): 'campaigns' | 'occasions' => (kind === 'CAMPAIGN' ? 'campaigns' : 'occasions');

export const isOn = (settings: WxSettingsDoc, kind: WxKind): boolean => settings[fieldOf(kind)].enabled;

export const safeguardsOf = (settings: WxSettingsDoc): WxSafeguards => ({ cooldown_seconds: settings.cooldown_seconds, max_intrusive: settings.max_intrusive });

const switchView = async (one: WxSwitchDoc) => ({
  enabled: one.enabled,
  reason: one.reason,
  changed_by: await auditActorName(one.changed_by || null),
  changed_at: one.changed_at?.toISOString() ?? null,
});

export async function settingsView(settings: WxSettingsDoc) {
  return {
    campaigns: await switchView(settings.campaigns),
    occasions: await switchView(settings.occasions),
    ...safeguardsOf(settings),
    updated_at: settings.updated_at?.toISOString() ?? null,
  };
}

async function save(patch: Record<string, unknown>): Promise<WxSettingsDoc> {
  const saved = await WxSettingsModel.findOneAndUpdate({ singleton_key: KEY }, { $set: patch }, { new: true, upsert: true, runValidators: true }).lean<WxSettingsDoc>().orFail();
  forgetLive();
  return saved;
}

export async function setSwitch(kind: WxKind, enabled: boolean, reason: string, actor: WxActor): Promise<WxSettingsDoc> {
  const why = reason.trim();
  const issues = new WxIssues();
  if (why.length < REASON.min || why.length > REASON.max) issues.add('reason', `Say why, in ${REASON.min} to ${REASON.max} characters.`);
  issues.refuseWrong();
  const before = await settingsDoc();
  const field = fieldOf(kind);
  const saved = await save({ [field]: { enabled, reason: why, changed_by: actor.id, changed_at: new Date() } });
  logs.server.warn('websiteExperience', 'emergencySwitch', { kind, enabled, reason: why, actor: actor.id, via: actor.via });
  await writeLog({
    kind,
    entity_id: 'emergency-switch',
    entity_name: 'Emergency switch',
    action: enabled ? 'SWITCHED_ON' : 'SWITCHED_OFF',
    actor,
    before: { enabled: before[field].enabled },
    after: { enabled, reason: why },
  });
  return saved;
}

export async function setSafeguards(input: WxSafeguards, actor: WxActor): Promise<WxSettingsDoc> {
  const issues = new WxIssues();
  const { cooldown, intrusive } = SAFEGUARD_LIMITS;
  if (!Number.isInteger(input.cooldown_seconds) || input.cooldown_seconds < cooldown.min || input.cooldown_seconds > cooldown.max) {
    issues.add('cooldown_seconds', `A whole number from ${cooldown.min} to ${cooldown.max}.`);
  }
  if (!Number.isInteger(input.max_intrusive) || input.max_intrusive < intrusive.min || input.max_intrusive > intrusive.max) {
    issues.add('max_intrusive', `A whole number from ${intrusive.min} to ${intrusive.max}.`);
  }
  issues.refuseWrong();
  const before = safeguardsOf(await settingsDoc());
  const saved = await save({ cooldown_seconds: input.cooldown_seconds, max_intrusive: input.max_intrusive });
  await writeLog({ kind: 'CAMPAIGN', entity_id: 'safeguards', entity_name: 'Visitor safeguards', action: 'SAFEGUARDS_CHANGED', actor, before: { ...before }, after: { ...safeguardsOf(saved) } });
  return saved;
}
