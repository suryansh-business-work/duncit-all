/**
 * CRM portal ↔ Duncit CRM app parity, read from the code: which GraphQL fields
 * each side really calls. Both run on the same backend, so a field one side
 * calls and the other does not is a feature only one of them has.
 *
 * Pure: `scripts/audit-crm-parity.mjs` reads the files, this works out the rest.
 */

const OPERATION = /\b(?:query|mutation|subscription)\s+(\w+)\s*(?:\([^{}`]*\)\s*)?\{/g;
const COMMENT = /#[^\n]*/g;

/** From just after an operation's `{`, the text of its first level only (no arguments, no nested selections). */
function firstLevel(source, start) {
  let depth = 1;
  let args = 0;
  let body = '';
  for (let i = start; i < source.length && depth > 0; i += 1) {
    const ch = source[i];
    if (ch === '`') break;
    if (ch === '(') args += 1;
    else if (ch === ')') args -= 1;
    else if (args === 0 && ch === '{') depth += 1;
    else if (args === 0 && ch === '}') depth -= 1;
    else if (args === 0 && depth === 1) body += ch;
  }
  return body;
}

/** The fields one operation's first level selects; an alias gives way to the field it renames. */
export function rootFields(body) {
  const text = body.replaceAll(COMMENT, ' ').replaceAll(/\.\.\.\s*\w+/g, ' ').replaceAll(/@\w+/g, ' ');
  const unaliased = text.replaceAll(/\b\w+\s*:\s*(\w+)/g, '$1');
  return unaliased.match(/\b[A-Za-z_]\w*\b/g) ?? [];
}

/** The const a template literal is assigned to, when the operation sits in one (`export const X = gql\``). */
function constBefore(source, index) {
  const open = source.lastIndexOf('`', index);
  const head = source.slice(Math.max(0, open - 200), open);
  const equals = head.lastIndexOf('=');
  const tag = head.slice(equals + 1).replaceAll(/\s+/g, '');
  if (equals === -1 || !/^(?:\w+\()?(?:gql)?\(?$/.test(tag)) return null;
  const [declared] = head.slice(0, equals).split(/\b(?:const|let)\s+/).slice(-1);
  const [name] = /^\w+/.exec(declared) ?? [''];
  const rest = declared.slice(name.length).trim();
  return rest === '' || rest.startsWith(':') ? name || null : null;
}

/** Every operation in one file: its name, the const that holds it and the fields it calls. */
export function operationsOf(source) {
  const found = [];
  for (const match of source.matchAll(OPERATION)) {
    // An operation lives in a template literal; prose such as "query afterwards {" does not.
    const ticks = source.slice(0, match.index).split('`').length - 1;
    if (ticks % 2 === 1) {
      found.push({
        name: match[1],
        holder: constBefore(source, match.index),
        fields: rootFields(firstLevel(source, match.index + match[0].length)),
      });
    }
  }
  return found;
}

/**
 * `files` is a list of { path, source }. Maps every called field to the file it
 * is called from. An operation whose const nothing else names is dead code and
 * counts for nothing.
 */
export function calledFields(files) {
  const all = files.map((file) => file.source).join('\n');
  const uses = (name) => all.match(new RegExp(String.raw`\b${name}\b`, 'g'))?.length ?? 0;
  const fields = new Map();
  for (const { path, source } of files) {
    for (const operation of operationsOf(source)) {
      const live = !operation.holder || uses(operation.holder) > 1;
      if (live) operation.fields.forEach((field) => fields.set(field, fields.get(field) ?? path));
    }
  }
  return fields;
}

/**
 * What one side calls and the other does not, minus the listed exceptions, plus
 * exceptions that no longer apply (so the list never hides a later gap).
 */
export function compare(web, app, exceptions) {
  const missingInApp = [...web].filter(([field]) => !app.has(field) && !(field in exceptions.webOnly));
  const missingInWeb = [...app].filter(([field]) => !web.has(field) && !(field in exceptions.appOnly));
  const stale = [
    ...Object.keys(exceptions.webOnly).filter((field) => app.has(field) || !web.has(field)),
    ...Object.keys(exceptions.appOnly).filter((field) => web.has(field) || !app.has(field)),
  ];
  return { missingInApp, missingInWeb, stale };
}
