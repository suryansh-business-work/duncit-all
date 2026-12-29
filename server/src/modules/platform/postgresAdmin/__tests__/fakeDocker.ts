/** A PostgreSQL container in memory: a folder of files, some databases, and the programs the module runs in it. */
type Callback = (error: Error | null, result?: { stdout: string; stderr: string }) => void;

export const docker = {
  files: new Map<string, number>(),
  copies: new Map<string, string | null>(),
  free: 1_000_000,
  /** Programs that fail, with what they say. */
  broken: new Map<string, string>(),
  /** Every command, as it was given. */
  ran: [] as string[][],
  /** Resolved before a dump goes on, so that a test can look at one in the making. */
  gate: Promise.resolve() as Promise<void>,
  reset() {
    this.files = new Map();
    this.copies = new Map();
    this.free = 1_000_000;
    this.broken = new Map();
    this.ran = [];
    this.gate = Promise.resolve();
  },
};

const DATABASE_BYTES = 4000;
const at = (path: string) => path.replace('/backups/', '');

function sql(statement: string): string {
  const [, name] = /DATABASE (?:IF EXISTS )?(copy_\w+)/.exec(statement) ?? [];
  if (statement.startsWith('CREATE DATABASE')) docker.copies.set(name, null);
  else if (statement.startsWith('DROP DATABASE')) docker.copies.delete(name);
  else if (statement.startsWith('COMMENT ON')) docker.copies.set(name, /IS '(.*)'$/.exec(statement)![1]);
  else if (statement.includes('FROM pg_database')) return JSON.stringify([...docker.copies].map(([copy, madeFrom]) => ({ name: copy, sizeBytes: 5000, madeFrom })));
  else if (statement.includes('server_version')) return '"19.0"';
  else if (statement.includes('FROM pg_class')) return JSON.stringify([{ name: 'finance.payment', sizeBytes: 300, records: 7 }, { name: 'restricted.source_document', sizeBytes: 900, records: 40 }]);
  else if (statement.includes('pg_database_size')) return String(DATABASE_BYTES);
  return '';
}

async function programs([program, ...args]: string[]): Promise<string> {
  const last = args.at(-1)!;
  switch (program) {
    case 'find':
      return `${[...docker.files].filter(([name]) => name.endsWith('.dump')).map(([name, bytes]) => `${name} ${bytes}`).join('\n')}\n`;
    case 'df':
      return `    1B-blocks     Avail\n      2000000   ${docker.free}\n`;
    case 'pg_dump':
      await docker.gate;
      docker.files.set(at(args[args.indexOf('-f') + 1]), 100);
      return '';
    case 'mv':
      docker.files.set(at(last), docker.files.get(at(args[0]))!);
      docker.files.delete(at(args[0]));
      return '';
    case 'rm':
      args.slice(1).forEach((path) => docker.files.delete(at(path)));
      return '';
    case 'psql':
      return sql(last);
    default:
      return '';
  }
}

export function execFile(file: string, args: string[], _options: object, done: Callback): void {
  docker.ran.push([file, ...args]);
  const [, , ...program] = args;
  const complaint = docker.broken.get(program[0]);
  if (complaint !== undefined) {
    done(Object.assign(new Error('Command failed'), { stderr: complaint }));
    return;
  }
  programs(program).then((stdout) => done(null, { stdout, stderr: '' }), done);
}
