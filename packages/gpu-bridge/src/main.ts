import { randomUUID } from 'node:crypto';
import os from 'node:os';
import type { Readable, Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { runBridge } from './bridge.js';
import { DuncitClient, pair } from './client.js';
import { loadCopy, localeOf, t } from './copy.js';
import { candidates } from './detect.js';
import { checkLine, diagnose } from './doctor.js';
import { stateDir } from './files.js';
import { FrameSaver, type Encoder } from './frames.js';
import { Probe, type NvidiaSmi } from './hardware.js';
import { forgetIdentity, loadIdentity, saveIdentity, serverUrl, type Identity } from './identity.js';
import { Journal } from './journal.js';
import { lock } from './lock.js';
import { serveMcp } from './mcp.js';
import { TIMINGS, type Timings } from './timings.js';
import { messageOf, toMb, type Log } from './util.js';
import { VERSION } from './version.js';

/** The commands. Everything the process is (arguments, streams, the environment) comes in, so a test can be one. */

export interface World {
  argv: readonly string[];
  env: NodeJS.ProcessEnv;
  input: Readable;
  output: Writable;
  log: Log;
  stop: AbortSignal;
  timings?: Timings;
  smi?: NvidiaSmi;
  freeRamMb?: () => number;
  encoder?: Encoder;
}

export const DEFAULT_SERVER = 'https://server.duncit.com';

/** A command as it is typed, over what it does. */
const command = (typed: readonly string[], about: string): string => [`  ${typed.join(' ')}`, `      ${about}`].join('\n');

const help = (): string =>
  [
    ['duncit-gpu-bridge', VERSION].join(' '),
    '',
    t('gpuBridge.help.what'),
    t('gpuBridge.help.calls'),
    '',
    command(['start', '[--code CODE]', '[--server URL]', '[--name NAME]'], t('gpuBridge.help.start')),
    command(['status'], t('gpuBridge.help.status')),
    command(['doctor'], t('gpuBridge.help.doctor')),
    command(['unpair'], t('gpuBridge.help.unpair')),
    command(['mcp'], t('gpuBridge.help.mcp')),
    command(['--comfy', 'URL'], t('gpuBridge.help.comfy')),
  ].join('\n');

interface Options {
  code?: string;
  server?: string;
  name?: string;
  comfy?: string;
}

class Cli {
  private readonly dir: string;

  constructor(
    private readonly world: World,
    private readonly options: Options
  ) {
    this.dir = stateDir(world.env);
  }

  private say(message: string): void {
    this.world.output.write(`${message}\n`);
  }

  private get timings(): Timings {
    return this.world.timings ?? TIMINGS;
  }

  private probe(): Probe {
    const given = this.options.comfy ?? this.world.env.DUNCIT_COMFY_URL;
    return new Probe({ addresses: candidates(given), log: this.world.log, ...(this.world.smi ? { smi: this.world.smi } : {}) });
  }

  /** The texts of the server this computer talks to, or is about to. */
  private async speak(): Promise<void> {
    const server = this.options.server ?? loadIdentity(this.dir)?.server;
    if (server) await loadCopy(serverUrl(server), localeOf(this.world.env), this.world.log);
  }

  private clientFor(identity: Identity): DuncitClient {
    return new DuncitClient(identity, this.world.log, this.timings.backoff);
  }

  private async pairNow(code: string): Promise<Identity> {
    const server = serverUrl(this.options.server ?? DEFAULT_SERVER);
    const name = this.options.name ?? os.hostname();
    const paired = await pair(server, code, name);
    const identity: Identity = { server, name, client_id: randomUUID(), ...paired };
    await saveIdentity(this.dir, identity);
    // A clip of the pairing before this one is not this one's to finish.
    Journal.in(this.dir).clear();
    this.say(t('gpuBridge.say.paired', { name }));
    return identity;
  }

  private notPaired(): number {
    this.say(t('gpuBridge.say.notPaired'));
    return 2;
  }

  private async start(): Promise<number> {
    const release = lock(this.dir);
    if (!release) {
      this.say(t('gpuBridge.say.running'));
      return 1;
    }
    try {
      await this.speak();
      const identity = this.options.code ? await this.pairNow(this.options.code) : loadIdentity(this.dir);
      if (!identity) return this.notPaired();
      this.say(t('gpuBridge.say.connected', { version: VERSION, host: new URL(identity.server).host }));
      const ended = await runBridge({
        client: this.clientFor(identity),
        probe: this.probe(),
        identity,
        journal: Journal.in(this.dir),
        dir: this.dir,
        stop: this.world.stop,
        timings: this.timings,
        log: this.world.log,
        frames: new FrameSaver(this.world.encoder),
        ...(this.world.freeRamMb ? { freeRamMb: this.world.freeRamMb } : {}),
      });
      if (ended === 'STOPPED') return 0;
      forgetIdentity(this.dir);
      return this.notPaired();
    } finally {
      release();
    }
  }

  private inHand(): string {
    const held = Journal.in(this.dir).entry;
    if (!held?.held) return t('gpuBridge.say.noClip');
    return t(held.files.length > 0 ? 'gpuBridge.say.sending' : 'gpuBridge.say.inHand', { run: held.call.request.run_id });
  }

  private status(): number {
    const identity = loadIdentity(this.dir);
    if (!identity) return this.notPaired();
    this.say(t('gpuBridge.say.status', { name: identity.name, host: new URL(identity.server).host }));
    this.say(this.inHand());
    return 0;
  }

  private async doctor(): Promise<number> {
    await this.speak();
    const identity = loadIdentity(this.dir);
    const checks = await diagnose(await this.probe().measure(), identity ? this.clientFor(identity) : null);
    for (const item of checks) this.say(checkLine(item));
    return checks.every((item) => item.ok) ? 0 : 1;
  }

  private async unpair(): Promise<number> {
    const identity = loadIdentity(this.dir);
    const told = identity ? await this.removed(identity) : true;
    forgetIdentity(this.dir);
    Journal.in(this.dir).clear();
    this.say(told ? t('gpuBridge.say.unpaired') : t('gpuBridge.say.forgotten'));
    return 0;
  }

  private async removed(identity: Identity): Promise<boolean> {
    try {
      await this.clientFor(identity).unpair(this.world.stop);
      return true;
    } catch (error) {
      this.world.log(t('gpuBridge.log.telling', { reason: messageOf(error) }));
      return false;
    }
  }

  private async mcp(): Promise<number> {
    await this.speak();
    const probe = this.probe();
    await serveMcp(
      {
        comfy: () => probe.comfy(),
        measure: () => probe.measure(),
        freeRamMb: this.world.freeRamMb ?? (() => toMb(os.freemem())),
        frames: new FrameSaver(this.world.encoder),
        timings: this.timings,
        log: this.world.log,
      },
      this.world.input,
      this.world.output
    );
    return 0;
  }

  run(command: string): Promise<number> | number {
    if (command === 'start') return this.start();
    if (command === 'status') return this.status();
    if (command === 'doctor') return this.doctor();
    if (command === 'unpair') return this.unpair();
    if (command === 'mcp') return this.mcp();
    if (command === 'version') this.say(VERSION);
    else this.say(help());
    return command === 'help' || command === 'version' ? 0 : 1;
  }
}

const OPTIONS = {
  code: { type: 'string' },
  server: { type: 'string' },
  name: { type: 'string' },
  comfy: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;

/** Run one command; the number is the exit code. */
export async function main(world: World): Promise<number> {
  try {
    const { values, positionals } = parseArgs({ args: [...world.argv], options: OPTIONS, allowPositionals: true });
    const { help, version, ...options } = values;
    if (version) return await new Cli(world, options).run('version');
    return await new Cli(world, options).run(help ? 'help' : (positionals[0] ?? 'help'));
  } catch (error) {
    world.log(messageOf(error));
    return 1;
  }
}
