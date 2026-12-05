import { CAPABILITIES, capabilityByOp, engineRefuses } from '@modules/platform/openwa/capabilities/registry';
import { DEFAULT_WA_ENGINE, WA_ENGINES, type WaEngine } from './whatsapp.model';
import { engineAvailable } from './whatsapp.routing';

/**
 * What each WhatsApp engine can do, read from the OpenWA capability registry (the gateway's own
 * engine matrix, assessed per operation), so the CRM, the apps and MCP never keep their own list.
 */

/** The gateway operation that creates a group: its engine rule is in the OpenWA registry. */
export const CREATE_GROUP_OP = 'GroupController_create';

/** The OpenWA operations Duncit offers that only this engine can run. */
export function opsOnlyOn(engine: WaEngine): string[] {
  const short = engine === DEFAULT_WA_ENGINE ? 'wwjs' : 'baileys';
  return CAPABILITIES.filter((capability) => capability.engines === short && capability.status !== 'EXCLUDED').map((capability) => capability.op);
}

/** True when an account on this engine can run the operation (unknown operations are not refused). */
export function engineCanRun(op: string, engine: string | null | undefined): boolean {
  const capability = capabilityByOp(op);
  return !capability || !engineRefuses(capability, engine ?? DEFAULT_WA_ENGINE);
}

export interface WaEngineOption {
  id: WaEngine;
  available: boolean;
  only_ops: string[];
}

export const waEngineOptions = (): WaEngineOption[] => WA_ENGINES.map((id) => ({ id, available: engineAvailable(id), only_ops: opsOnlyOn(id) }));
