/**
 * The OpenWA gateway's engine matrix (portals/crm/open-wa-server/src/engine/engine-capability-matrix.ts)
 * against the server's capability registry. Used by scripts/openwa-capabilities.mjs, so a gateway
 * upgrade that moves a capability to another engine fails CI until the registry follows.
 */

/**
 * Each method the matrix limits (a cell that is not `supported`), as the registry's engines value:
 * `wwjs`, `baileys`, or `none` when neither engine can run it.
 * @param {string} source the matrix file's text
 * @returns {Map<string, 'wwjs' | 'baileys' | 'none'>}
 */
export function parseMatrix(source) {
  const limited = new Map();
  const row = /^ {2}(\w+): \{\s*\n\s*wwjs: \{ status: '([a-z-]+)'[^\n]*\n\s*baileys: \{ status: '([a-z-]+)'/gm;
  for (const [, method, wwjs, baileys] of source.matchAll(row)) {
    if (wwjs === 'supported' && baileys === 'supported') continue;
    if (wwjs === 'supported') limited.set(method, 'wwjs');
    else limited.set(method, baileys === 'supported' ? 'baileys' : 'none');
  }
  return limited;
}

/**
 * Where the registry's engines disagree with the matrix. An entry limited to one engine names the
 * engine method behind it (`engine_method`); every method the matrix limits is named by an entry
 * (`engine_method`, or `engine_partial` when it limits only part of an operation), unless no engine
 * can run it at all (then no operation can offer it).
 * @param {{ op: string, engines: string, engine_method?: string, engine_partial?: string[] }[]} capabilities
 * @param {Map<string, string>} limited parseMatrix's answer
 * @returns {string[]}
 */
export function engineProblems(capabilities, limited) {
  const problems = [];
  const named = new Set();
  for (const entry of capabilities) {
    for (const method of entry.engine_partial ?? []) named.add(method);
    if (!entry.engine_method) {
      if (entry.engines !== 'both') problems.push(`${entry.op}: limited to ${entry.engines} — name the engine method behind it (engine_method)`);
      continue;
    }
    named.add(entry.engine_method);
    const expected = limited.get(entry.engine_method) ?? 'both';
    if (expected !== entry.engines) {
      problems.push(`${entry.op}: the gateway's engine matrix says ${entry.engine_method} runs on ${expected}, the registry says ${entry.engines}`);
    }
  }
  for (const [method, engines] of limited) {
    if (engines !== 'none' && !named.has(method)) {
      problems.push(`${method}: the gateway limits it to ${engines}, but no registry entry names it (engine_method or engine_partial)`);
    }
  }
  return problems;
}
