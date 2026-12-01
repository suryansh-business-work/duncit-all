#!/usr/bin/env node
import { main } from './main.js';

/** The process around `main`: its arguments, its streams, and Ctrl+C. */

const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

process.exitCode = await main({
  argv: process.argv.slice(2),
  env: process.env,
  input: process.stdin,
  output: process.stdout,
  log: (message) => {
    process.stderr.write(`${new Date().toISOString()} ${message}\n`);
  },
  stop: stop.signal,
});
