import registryJson from './openwa-capabilities.json';

/**
 * Every operation the OpenWA gateway offers, with what Duncit does about it. The JSON is written by
 * `node scripts/openwa-capabilities.mjs --write` from the gateway's committed openapi.json: the gateway
 * decides method, path and input, a person decides status, access, tool, engines and the reasons.
 * CI fails when the gateway gains an operation nobody has assessed (shared-gates.yml).
 */

export type CapabilityStatus = 'IMPLEMENTED' | 'EXISTING' | 'EXCLUDED' | 'UNASSESSED';
export type CapabilityAccess = 'READ' | 'WRITE' | 'DESTRUCTIVE';
/** Which engine runs it: both, only whatsapp-web.js (`wwjs`) or only Baileys; the other answers 501. */
export type CapabilityEngines = 'both' | 'wwjs' | 'baileys';
export type ExclusionReason =
  | 'SECURITY'
  | 'PERSON_ONLY'
  | 'COMMUNICATIONS_PORTAL'
  | 'DUNCIT_SAFETY'
  | 'INTERNAL'
  | 'MANAGED_BY_DUNCIT'
  | 'IRREVERSIBLE';

/** A JSON Schema as the generator copied it from the spec. */
export interface JsonSchemaNode {
  type?: string;
  properties?: Record<string, JsonSchemaNode>;
  required?: string[];
  description?: string;
  [keyword: string]: unknown;
}

export interface CapabilityInput {
  /** Path parameter names in order; `sessionId` is filled from the account, never typed. */
  path: string[];
  query: JsonSchemaNode | null;
  body: JsonSchemaNode | null;
  body_type: string | null;
}

export interface Capability {
  /** The gateway's operationId, e.g. `MessageController_sendText`. */
  op: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Under `/api`, with `{param}` placeholders. */
  path: string;
  area: string;
  access: CapabilityAccess;
  status: CapabilityStatus;
  tool: string | null;
  engines: CapabilityEngines;
  /** Reaches WhatsApp or a person (a send, a group change); false for gateway-local work. */
  outward: boolean;
  /** Served by a dedicated GraphQL field (chat history), not by the generic runner. */
  typed: boolean;
  reason: ExclusionReason | null;
  note: string;
  input?: CapabilityInput;
  /** The gateway engine method behind an engine-limited entry (checked against its engine matrix). */
  engine_method?: string;
  /** Engine methods that limit only part of this operation (its note says which part). */
  engine_partial?: string[];
}

interface Registry {
  assessed_version: string;
  capabilities: Capability[];
}

const REGISTRY = registryJson as Registry;

/** The gateway version the registry was assessed against. */
export const ASSESSED_VERSION: string = REGISTRY.assessed_version;

export const CAPABILITIES: readonly Capability[] = REGISTRY.capabilities;

const BY_OP: ReadonlyMap<string, Capability> = new Map(CAPABILITIES.map((c) => [c.op, c]));

/** The capabilities the generic runner serves: implemented, with an input, not served by a typed field. */
export const RUNNABLE: readonly Capability[] = CAPABILITIES.filter((c) => c.status === 'IMPLEMENTED' && !c.typed && !!c.input);

const RUNNABLE_BY_OP: ReadonlyMap<string, Capability> = new Map(RUNNABLE.map((c) => [c.op, c]));
const RUNNABLE_BY_TOOL: ReadonlyMap<string, Capability> = new Map(RUNNABLE.map((c) => [c.tool ?? c.op, c]));

export const capabilityByOp = (op: string): Capability | undefined => BY_OP.get(op);

/** A runnable capability named by its operationId or its tool name; undefined for anything else. */
export const runnableCapability = (name: string): Capability | undefined => RUNNABLE_BY_OP.get(name) ?? RUNNABLE_BY_TOOL.get(name);

/** True when the gateway refuses this capability on the engine a session runs. */
export function engineRefuses(capability: Pick<Capability, 'engines'>, engine: string | null | undefined): boolean {
  if (capability.engines === 'both' || !engine) return false;
  const running = /baileys/i.test(engine) ? 'baileys' : 'wwjs';
  return running !== capability.engines;
}
