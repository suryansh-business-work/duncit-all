#!/usr/bin/env node
/**
 * Keeps the server's OpenWA capability registry in step with the gateway it talks to.
 *
 *   node scripts/openwa-capabilities.mjs          check; exit 1 on any drift
 *   node scripts/openwa-capabilities.mjs --write  refresh the registry from the gateway's openapi.json
 *
 * The gateway (portals/crm/open-wa-server) commits its own OpenAPI snapshot. Every operation in it
 * must have one entry in server/src/modules/platform/openwa/capabilities/openwa-capabilities.json,
 * saying what Duncit does with it:
 *   IMPLEMENTED  an openwa_* MCP tool and the Tech portal run it (input schema copied from the spec);
 *                `typed: true` when a dedicated GraphQL field serves it (chat history) instead of the generic runner;
 *   EXISTING     an older CRM tool already runs it (`tool` names that tool);
 *   EXCLUDED     deliberately not exposed — `reason` + `note` say why;
 *   UNASSESSED   new in the gateway, nobody has decided yet. CI fails until someone does.
 *
 * What a person decides (status, access, tool, engines, outward, reason, note, engine_method,
 * engine_partial) is kept by --write;
 * what the gateway decides (method, path, area, input) is always re-read from the spec, so an upgrade
 * that changes a body field is caught here and not by a refused call in production.
 *
 * Engines must agree with the gateway's own engine matrix (lib/openwa-engine-matrix.mjs): an entry
 * limited to one engine names the engine method behind it, and every method the matrix limits is
 * named by an entry, so an upgrade that moves a capability to another engine fails CI here.
 *
 * Re-vendoring the gateway: run --write, give every UNASSESSED entry a status, review the diff, commit.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineProblems, parseMatrix } from './lib/openwa-engine-matrix.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC_PATH = join(ROOT, 'portals/crm/open-wa-server/openapi.json');
const REGISTRY_PATH = join(ROOT, 'server/src/modules/platform/openwa/capabilities/openwa-capabilities.json');
const MATRIX_PATH = join(ROOT, 'portals/crm/open-wa-server/src/engine/engine-capability-matrix.ts');
const NAME = 'openwa-capabilities';
const WRITE = process.argv.includes('--write');

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const STATUSES = new Set(['IMPLEMENTED', 'EXISTING', 'EXCLUDED', 'UNASSESSED']);
const ACCESS = new Set(['READ', 'WRITE', 'DESTRUCTIVE']);
const ENGINES = new Set(['both', 'wwjs', 'baileys']);
const REASONS = new Set(['SECURITY', 'PERSON_ONLY', 'COMMUNICATIONS_PORTAL', 'DUNCIT_SAFETY', 'INTERNAL', 'MANAGED_BY_DUNCIT', 'IRREVERSIBLE']);
/** JSON Schema keywords worth keeping; examples and vendor extensions only cost tokens. */
const KEEP = new Set(['type', 'properties', 'required', 'items', 'enum', 'minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'format', 'default', 'description', 'nullable', 'oneOf', 'anyOf', 'additionalProperties']);
const DESCRIPTION_MAX = 240;
const TOOL_NAME = /^openwa_[a-z0-9_]{3,56}$/;

const spec = JSON.parse(readFileSync(SPEC_PATH, 'utf8'));
const schemas = spec.components?.schemas ?? {};

/** A schema with every $ref inlined and only the keywords a caller needs. */
function clean(node, depth = 0) {
  if (Array.isArray(node)) return node.map((item) => clean(item, depth));
  if (!node || typeof node !== 'object') return node;
  if (node.$ref) {
    if (depth > 8) return { type: 'object' };
    return clean(schemas[node.$ref.split('/').pop()] ?? { type: 'object' }, depth + 1);
  }
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (!KEEP.has(key)) continue;
    if (key === 'description') out.description = String(value).replace(/\s+/g, ' ').trim().slice(0, DESCRIPTION_MAX);
    else if (key === 'properties') out.properties = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, clean(child, depth + 1)]));
    else out[key] = clean(value, depth + 1);
  }
  return out;
}

/** The arguments of one operation: path parameter names, then query and JSON body as object schemas. */
function inputOf(operation, path) {
  const params = (operation.parameters ?? []).filter((p) => p.in === 'path' || p.in === 'query');
  const pathNames = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const query = params.filter((p) => p.in === 'query');
  const content = operation.requestBody?.content ?? {};
  const json = content['application/json']?.schema;
  return {
    path: pathNames,
    query: query.length
      ? {
          type: 'object',
          properties: Object.fromEntries(query.map((p) => [p.name, clean({ ...p.schema, description: p.description ?? p.schema?.description })])),
          required: query.filter((p) => p.required).map((p) => p.name),
        }
      : null,
    body: json ? clean(json) : null,
    body_type: Object.keys(content)[0] ?? null,
  };
}

function specOperations() {
  const out = [];
  for (const [rawPath, item] of Object.entries(spec.paths)) {
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) continue;
      const path = rawPath.replace(/^\/api/, '');
      out.push({ op: operation.operationId, method: method.toUpperCase(), path, area: operation.tags?.[0] ?? 'other', operation });
    }
  }
  return out;
}

/** Problems with what a person decided for one entry. */
function entryProblems(entry) {
  const problems = [];
  const where = `${entry.op}:`;
  if (!STATUSES.has(entry.status)) problems.push(`${where} unknown status ${entry.status}`);
  if (entry.status === 'UNASSESSED') problems.push(`${where} new in the gateway — give it a status (IMPLEMENTED, EXISTING or EXCLUDED)`);
  if (!ACCESS.has(entry.access)) problems.push(`${where} access must be READ, WRITE or DESTRUCTIVE`);
  if (!ENGINES.has(entry.engines)) problems.push(`${where} engines must be both, wwjs or baileys`);
  if (entry.status === 'IMPLEMENTED' && !TOOL_NAME.test(entry.tool ?? '')) problems.push(`${where} an IMPLEMENTED entry needs an openwa_* tool name`);
  if (entry.status === 'EXISTING' && !entry.tool) problems.push(`${where} an EXISTING entry names the tool that runs it`);
  if (entry.status === 'EXCLUDED' && (!REASONS.has(entry.reason) || !entry.note)) problems.push(`${where} an EXCLUDED entry needs a known reason and a note`);
  if (entry.status === 'IMPLEMENTED' && entry.access === 'READ' && entry.outward) problems.push(`${where} a READ cannot be outward`);
  return problems;
}

/** What an operation nobody assessed yet is taken to do, by its method. */
const DEFAULT_ACCESS = { GET: 'READ', DELETE: 'DESTRUCTIVE' };

function build(current) {
  const byOp = new Map((current?.capabilities ?? []).map((entry) => [entry.op, entry]));
  const seen = new Set();
  const problems = [];
  const capabilities = specOperations().map(({ op, method, path, area, operation }) => {
    seen.add(op);
    const kept = byOp.get(op);
    const access = kept?.access ?? DEFAULT_ACCESS[method] ?? 'WRITE';
    const status = kept?.status ?? 'UNASSESSED';
    return {
      op,
      method,
      path,
      area,
      access,
      status,
      tool: kept?.tool ?? null,
      engines: kept?.engines ?? 'both',
      outward: kept?.outward ?? access !== 'READ',
      typed: kept?.typed ?? false,
      reason: kept?.reason ?? null,
      note: kept?.note ?? String(operation.summary ?? '').slice(0, 160),
      ...(kept?.engine_method ? { engine_method: kept.engine_method } : {}),
      ...(kept?.engine_partial ? { engine_partial: kept.engine_partial } : {}),
      ...(status === 'IMPLEMENTED' ? { input: inputOf(operation, path) } : {}),
    };
  });
  for (const op of byOp.keys()) if (!seen.has(op)) problems.push(`${op}: no longer in the gateway — --write drops it; remove its tool and portal use`);
  const tools = new Map();
  for (const entry of capabilities) {
    problems.push(...entryProblems(entry));
    if (entry.status !== 'IMPLEMENTED') continue;
    if (tools.has(entry.tool)) problems.push(`${entry.op}: tool ${entry.tool} is also ${tools.get(entry.tool)}`);
    tools.set(entry.tool, entry.op);
  }
  problems.push(...engineProblems(capabilities, parseMatrix(readFileSync(MATRIX_PATH, 'utf8'))));
  capabilities.sort((a, b) => a.area.localeCompare(b.area) || a.op.localeCompare(b.op));
  return { registry: { assessed_version: spec.info.version, capabilities }, problems };
}

const text = (registry) => `${JSON.stringify(registry, null, 2)}\n`;
const current = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
const { registry, problems } = build(current);

if (WRITE) {
  writeFileSync(REGISTRY_PATH, text(registry));
  console.log(`${NAME}: wrote ${registry.capabilities.length} operations for OpenWA ${registry.assessed_version}`);
  for (const problem of problems) console.log(`  - ${problem}`);
  process.exit(0);
}

if (text(registry) !== readFileSync(REGISTRY_PATH, 'utf8').replaceAll('\r\n', '\n')) {
  problems.unshift(`the registry is stale against the gateway's openapi.json (OpenWA ${spec.info.version}) — run node scripts/${NAME}.mjs --write`);
}
const count = (status) => registry.capabilities.filter((entry) => entry.status === status).length;
if (problems.length > 0) {
  console.error(`${NAME}: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  `${NAME}: ${registry.capabilities.length} OpenWA ${registry.assessed_version} operations assessed — ${count('IMPLEMENTED')} implemented, ${count('EXISTING')} existing, ${count('EXCLUDED')} excluded`
);
