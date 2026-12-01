import { readFileSync } from 'node:fs';

/** The version this package was packed as; read, so it is written in one place. */
export const VERSION: string = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
