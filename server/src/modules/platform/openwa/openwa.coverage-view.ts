import { z } from 'zod';
import { gatewayClient } from '@modules/crm/whatsapp/whatsapp.gateway';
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

export async function coverageView(settings: OpenWaSettings, filter: CoverageFilter) {
  const engine = await engineNow();
  const matrix = await coverage(settings, engine, filter);
  return {
    ...matrix,
    assessed_version: ASSESSED_VERSION,
    engine,
    returned: matrix.rows.length,
    rows: matrix.rows.map((row) => ({ ...row, input_schema_json: inputSchemaJson(row.op) })),
  };
}
