import { Types } from 'mongoose';
import type { IntelActor } from '../access/intel.access';
import { IntelConnectorModel } from '../connectors/intelConnector.model';
import type { IntelSource } from '../intel.constants';
import { intelSettingsService } from '../settings/intelSettings.service';
import { IntelSyncRunModel } from './intelSyncRun.model';

/**
 * The progress bars: every sync waiting or running now. Everyone in Intel sees
 * how far a source they may use is; what it is reading at this moment (a
 * channel, a collection) is for admins, who can see the connector anyway.
 */
export async function syncProgress(actor: IntelActor) {
  const settings = await intelSettingsService.get();
  const policy = intelSettingsService.policyFor(settings, actor.level);
  const runs = await IntelSyncRunModel.find({ status: { $in: ['QUEUED', 'RUNNING'] } }, { log: 0 }).sort({ created_at: 1 }).limit(100).lean();
  const inReach = runs.filter((r) => policy.sources.includes(r.kind as IntelSource));
  const ids = inReach.map((r) => r.connector_id).filter((id) => Types.ObjectId.isValid(id));
  const connectors = new Map((await IntelConnectorModel.find({ _id: { $in: ids } }, { environment: 1 }).lean()).map((c) => [String(c._id), c.environment]));
  const visible = inReach.filter((r) => {
    const environment = connectors.get(r.connector_id);
    return environment !== undefined && (environment === 'BOTH' || policy.environments.includes(environment));
  });
  const isAdmin = actor.level !== 'EMPLOYEE';
  return visible.map((r) => ({
    run_id: String(r._id),
    connector_id: r.connector_id,
    kind: r.kind,
    status: r.status,
    percent: r.percent ?? 0,
    stage: r.stage ?? 'STARTING',
    item: isAdmin ? (r.item ?? '') : '',
    stats: r.stats,
    started_at: r.started_at,
  }));
}
