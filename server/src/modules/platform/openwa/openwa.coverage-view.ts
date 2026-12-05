import { z } from 'zod';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
import { DEFAULT_WA_ENGINE, WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import { logs } from '@observability/log';
import { ASSESSED_VERSION, runnableCapability } from './capabilities/registry';
import { coverage, type CoverageFilter } from './openwa.coverage';
import { currentEngine } from './openwa.engine';
import { cachedInputSchema } from './openwa.input';
import type { OpenWaSettings } from './openwa.settings';

/**
 * The coverage matrix as Tech › OpenWA › Coverage and openwa_coverage show it: every row, the engine
 * the gateway runs now (when it answers), and the input schema each runnable tool takes.
 */

const schemaJson = new Map<string, string>();

/** The JSON Schema an AI client is shown for this capability; null when Duncit does not run it. */
export function inputSchemaJson(op: string): string | null {
  const capability = runnableCapability(op);
  if (!capability) return null;
  const hit = schemaJson.get(op);
  if (hit) return hit;
  const json = JSON.stringify(z.toJSONSchema(cachedInputSchema(capability)));
  schemaJson.set(op, json);
  return json;
}

async function engineNow(): Promise<string | null> {
  try {
    return await currentEngine(await gatewayClient());
  } catch (error) {
    logs.server.warn('platform.openwa', 'coverage engine', { error });
    return null;
  }
}

/** The engines the connected accounts run; they decide what can run now. */
async function connectedEngines(): Promise<string[]> {
  const rows = await WaConnectionModel.find({ status: 'CONNECTED' }).select('engine').lean<{ engine?: string | null }[]>();
  return [...new Set(rows.map((row) => row.engine ?? DEFAULT_WA_ENGINE))];
}

export async function coverageView(settings: OpenWaSettings, filter: CoverageFilter) {
  const [engine, connected] = await Promise.all([engineNow(), connectedEngines()]);
  // With no account connected, what the first gateway runs is the best answer there is.
  const matrix = await coverage(settings, connected.length > 0 ? connected : engine, filter);
  return {
    ...matrix,
    assessed_version: ASSESSED_VERSION,
    engine,
    returned: matrix.rows.length,
    rows: matrix.rows.map((row) => ({ ...row, input_schema_json: inputSchemaJson(row.op) })),
  };
}
