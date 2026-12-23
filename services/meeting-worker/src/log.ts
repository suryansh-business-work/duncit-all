/**
 * One JSON line per entry on stdout/stderr, which Docker collects. Callers pass
 * ids and codes only — never a page's content, a chat message or a credential.
 */
type Fields = Record<string, unknown>;

const line = (level: string, operation: string, fields: Fields): string =>
  JSON.stringify({ level, component: 'meeting-worker', operation, at: new Date().toISOString(), ...fields });

export const log = {
  info: (operation: string, fields: Fields = {}): void => {
    process.stdout.write(`${line('info', operation, fields)}\n`);
  },
  warn: (operation: string, fields: Fields = {}): void => {
    process.stderr.write(`${line('warn', operation, fields)}\n`);
  },
};

/** A meeting link as it may be logged: no query string, which can carry an invite token. */
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'invalid-url';
  }
}

/** The kind of an error, never its message (which can quote a page). */
export const errorName = (error: unknown): string => (error instanceof Error ? error.name : typeof error);
