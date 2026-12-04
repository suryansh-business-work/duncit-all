import { FEATURE_BY_KEY } from '../clickstream.features';
import { isRuleLive } from './clickstreamConfig.resolve';
import { environmentDefaults, getConfigState } from './clickstreamConfig.store';

/**
 * A server-side switch at the global level (processing, intelligence,
 * operations): MCP access, exports, aggregation, cleanup. A live GLOBAL rule
 * (a temporary or scheduled activation) wins over the saved switch; narrower
 * audience rules do not apply — these are about the server's own work, not
 * about what an app collects. A capture switch also reads off while the kill
 * switch is on.
 */
export async function isServerFeatureOn(key: string, now = new Date()): Promise<boolean> {
  const entry = FEATURE_BY_KEY.get(key);
  if (!entry) return false;
  const state = await getConfigState();
  if (state.killed && (entry.collection || entry.group === 'SESSION')) return false;
  const temporary = state.rules.filter((rule) => rule.scope === 'GLOBAL' && key in rule.features && isRuleLive(rule, now));
  if (temporary.length > 0) return temporary.every((rule) => rule.features[key]);
  return state.features[key] ?? environmentDefaults()[key] ?? false;
}
