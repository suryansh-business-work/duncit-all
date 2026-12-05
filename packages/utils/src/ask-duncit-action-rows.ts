/**
 * What an Ask Duncit change will do, as rows a person can read: "First name ·
 * Suryansh" instead of the raw arguments the approval card used to print
 * (`{"input":{"first_name":"Suryansh",…}}`). Shared by mWeb's ActionCard and
 * the native AskActionCard so both cards say exactly the same thing.
 *
 * The preview arrives as the server's masked JSON. Anything that does not read
 * as JSON (a preview cut at its size limit, or a masked number that broke it) gives
 * `null`, and the card falls back to the text as it came.
 */

/** A value the card renders with app copy rather than as it was sent. */
export type AskDuncitArgValue =
  | { kind: "text"; text: string }
  | { kind: "yes" }
  | { kind: "no" }
  | { kind: "cleared" };

export interface AskDuncitArgRow {
  /** Stable React key: the dotted path of the field. */
  key: string;
  label: string;
  value: AskDuncitArgValue;
}

/** Copy for the values that are not shown as sent. */
export const ASK_DUNCIT_ARG_VALUE_KEYS = {
  yes: "askDuncit.action.yes",
  no: "askDuncit.action.no",
  cleared: "askDuncit.action.cleared",
} as const satisfies Readonly<Record<string, string>>;

/** At most this many rows, so a large change cannot push Approve off the screen. */
export const ASK_DUNCIT_MAX_ARG_ROWS = 12;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** "first_name", "firstName" and "first-name" all read "First name". */
export function humanizeArgKey(key: string): string {
  const words = key
    .replaceAll(/([a-z\d])([A-Z])/g, "$1 $2")
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

function scalar(value: unknown): AskDuncitArgValue {
  if (value === null) return { kind: "cleared" };
  if (value === true) return { kind: "yes" };
  if (value === false) return { kind: "no" };
  return { kind: "text", text: String(value) };
}

const isScalar = (value: unknown): boolean =>
  !isPlainObject(value) && !Array.isArray(value);

function flatten(
  value: unknown,
  path: string,
  label: string,
  out: AskDuncitArgRow[],
): void {
  if (Array.isArray(value) && value.every(isScalar)) {
    out.push({
      key: path,
      label,
      value: { kind: "text", text: value.map(String).join(", ") },
    });
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      flatten(item, `${path}.${index}`, `${label} ${index + 1}`, out);
    }
    return;
  }
  if (!isPlainObject(value)) {
    out.push({ key: path, label, value: scalar(value) });
    return;
  }
  for (const [key, inner] of Object.entries(value)) {
    const name = humanizeArgKey(key);
    flatten(
      inner,
      path ? `${path}.${key}` : key,
      label ? `${label} · ${name}` : name,
      out,
    );
  }
}

/** Past a lone wrapper object such as `input`, which says nothing to the person. */
function unwrap(value: Record<string, unknown>): Record<string, unknown> {
  const values = Object.values(value);
  const only = values.length === 1 ? values[0] : undefined;
  return isPlainObject(only) ? unwrap(only) : value;
}

function parse(preview: string): unknown {
  try {
    return JSON.parse(preview);
  } catch {
    return undefined;
  }
}

/** The change as rows, or null when the preview is not readable JSON (show it as text then). */
export function askDuncitActionRows(
  preview: string | null | undefined,
): AskDuncitArgRow[] | null {
  const parsed = parse(preview ?? "");
  if (!isPlainObject(parsed)) return null;
  const rows: AskDuncitArgRow[] = [];
  flatten(unwrap(parsed), "", "", rows);
  return rows.slice(0, ASK_DUNCIT_MAX_ARG_ROWS);
}
