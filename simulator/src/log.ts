/**
 * One JSON line per entry on stdout/stderr, which Docker collects. Callers pass
 * ids and codes only — never a page's content, a typed value or a credential.
 */
type Fields = Record<string, unknown>;

const line = (level: string, operation: string, fields: Fields): string =>
  JSON.stringify({ level, component: 'simulator', operation, at: new Date().toISOString(), ...fields });

export const log = {
  info: (operation: string, fields: Fields = {}): void => {
    process.stdout.write(`${line('info', operation, fields)}\n`);
  },
  warn: (operation: string, fields: Fields = {}): void => {
    process.stderr.write(`${line('warn', operation, fields)}\n`);
  },
};
