import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { z } from 'zod';
import { ASSESSED_VERSION, CAPABILITIES, RUNNABLE, capabilityByOp, engineRefuses, runnableCapability } from '../../capabilities/registry';
import { inputSchemaOf } from '../../openwa.input';

/** The capability registry: what Duncit runs, by which name, on which engine — and that it matches the gateway. */
const REPO_ROOT = resolve(__dirname, '../../../../../../..');

describe('engineRefuses', () => {
  it('never refuses a capability both engines can do, nor when the engine is unknown', () => {
    expect(engineRefuses({ engines: 'both' }, 'baileys')).toBe(false);
    expect(engineRefuses({ engines: 'wwjs' }, null)).toBe(false);
    expect(engineRefuses({ engines: 'baileys' }, undefined)).toBe(false);
    expect(engineRefuses({ engines: 'baileys' }, '')).toBe(false);
  });

  it('refuses an engine-only capability on the other engine, whatever case the engine is named in', () => {
    expect(engineRefuses({ engines: 'wwjs' }, 'Baileys-MD')).toBe(true);
    expect(engineRefuses({ engines: 'baileys' }, 'whatsapp-web.js')).toBe(true);
  });

  it('lets an engine-only capability run on its own engine', () => {
    expect(engineRefuses({ engines: 'wwjs' }, 'whatsapp-web.js')).toBe(false);
    expect(engineRefuses({ engines: 'baileys' }, 'baileys')).toBe(false);
  });
});

describe('runnableCapability / capabilityByOp', () => {
  it('finds a runnable capability by its operation id and by its tool name', () => {
    expect(runnableCapability('MessageController_sendText')?.tool).toBe('openwa_message_send_text');
    expect(runnableCapability('openwa_message_send_text')?.op).toBe('MessageController_sendText');
  });

  it('runs nothing that is excluded, served by an older tool, typed, or unknown', () => {
    const excluded = CAPABILITIES.find((c) => c.status === 'EXCLUDED');
    const existing = CAPABILITIES.find((c) => c.status === 'EXISTING');
    expect(excluded && runnableCapability(excluded.op)).toBeUndefined();
    expect(existing && runnableCapability(existing.op)).toBeUndefined();
    expect(runnableCapability('MessageController_getChatHistory')).toBeUndefined();
    expect(runnableCapability('openwa_chat_history')).toBeUndefined();
    expect(runnableCapability('fetch_anything')).toBeUndefined();
  });

  it('still describes an excluded capability by its operation id', () => {
    expect(capabilityByOp('AuthController_create')).toMatchObject({ status: 'EXCLUDED', reason: 'SECURITY' });
    expect(capabilityByOp('nope')).toBeUndefined();
  });
});

describe('the registry as committed', () => {
  it('builds an input schema for every runnable capability that converts to JSON Schema', () => {
    for (const capability of RUNNABLE) {
      const json = z.toJSONSchema(inputSchemaOf(capability)) as { type?: string; additionalProperties?: boolean };
      expect({ op: capability.op, type: json.type, strict: json.additionalProperties }).toEqual({ op: capability.op, type: 'object', strict: false });
    }
  });

  it('gives every runnable capability a unique openwa_* tool name', () => {
    const names = RUNNABLE.map((c) => c.tool);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^openwa_[a-z0-9_]{3,56}$/);
  });

  it('leaves nothing unassessed, and gives every exclusion a reason and a note', () => {
    expect(CAPABILITIES.filter((c) => c.status === 'UNASSESSED')).toEqual([]);
    for (const excluded of CAPABILITIES.filter((c) => c.status === 'EXCLUDED')) {
      expect({ op: excluded.op, reason: !!excluded.reason, note: excluded.note.length > 0 }).toEqual({ op: excluded.op, reason: true, note: true });
    }
  });

  it('never calls a read outward', () => {
    expect(RUNNABLE.filter((c) => c.access === 'READ' && c.outward).map((c) => c.op)).toEqual([]);
  });

  it('matches the gateway’s committed openapi.json (scripts/openwa-capabilities.mjs exits 0)', () => {
    const out = execFileSync(process.execPath, ['scripts/openwa-capabilities.mjs'], { cwd: REPO_ROOT, encoding: 'utf8' });
    expect(out).toContain(`OpenWA ${ASSESSED_VERSION} operations assessed`);
  });
});
