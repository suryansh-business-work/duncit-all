/**
 * Where connector credentials come from: the built-in sources (Duncit's and
 * Duncit Lite's production and staging databases, Duncit MCP), the reserved ids the connector input
 * accepts, the OAuth state that routes Google's callback to Intel, and which
 * OpenAI models count as chat models.
 */
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { validate } from '@utils/validate';
import { INTEL_GMAIL_PURPOSE, MAIL_AUTOMATION_PURPOSE, oauthStatePurpose, signOAuthState, verifyOAuthState } from '@modules/platform/mailAutomation/gmail.oauth';
import { builtinDatabase, builtinDatabaseEntry, builtinDatabaseEnvironment, builtinEntryOptions, builtinEnvironment, isBuiltinEntry, serverEnvironment } from '../../connectors/intel.builtin';
import { CONFIG_SCHEMAS, connectorInputSchema } from '../../connectors/intelConnector.schema';
import { isChatModel } from '../../index/intel.models';

const ENV_KEYS = ['NODE_ENV', 'APP_ENV', 'MONGO_URI', 'MONGO_DB_NAME', 'DATA_CLONE_TARGET_DB', 'LITE_MONGO_DB_NAME', 'STAGING_LITE_MONGO_DB_NAME', 'JWT_SECRET'] as const;
const saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
/** The live connection's database, which mongoose only sets once connected. */
const connection = mongoose.connection as unknown as { db?: { databaseName: string } };
const URI = 'mongodb://duncit_prod:pw@duncit-mongo:27017/?replicaSet=rs0';

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
});
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  delete connection.db;
});

/** The production stack as the deploy writes it: no MONGO_DB_NAME (the URI's default database), staging pinned for Data Clone, both Lite names. */
function productionServer() {
  process.env.NODE_ENV = 'production';
  delete process.env.APP_ENV;
  process.env.MONGO_URI = ` ${URI} `;
  delete process.env.MONGO_DB_NAME;
  process.env.DATA_CLONE_TARGET_DB = 'duncit-staging';
  process.env.LITE_MONGO_DB_NAME = 'duncit-lite';
  process.env.STAGING_LITE_MONGO_DB_NAME = 'duncit-lite-staging';
  connection.db = { databaseName: 'test' };
}

/** The staging stack: its own databases pinned by MONGO_DB_NAME and LITE_MONGO_DB_NAME, and the same pins. */
function stagingServer() {
  process.env.NODE_ENV = 'production';
  process.env.APP_ENV = 'staging';
  process.env.MONGO_URI = URI;
  process.env.MONGO_DB_NAME = 'duncit-staging';
  process.env.DATA_CLONE_TARGET_DB = 'duncit-staging';
  process.env.LITE_MONGO_DB_NAME = 'duncit-lite-staging';
  process.env.STAGING_LITE_MONGO_DB_NAME = 'duncit-lite-staging';
}

const databaseOf = (id: string) => builtinDatabaseEntry(id)?.config.database ?? null;

describe('serverEnvironment', () => {
  it('is PRODUCTION only on a production build of the production stack', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.APP_ENV;
    expect(serverEnvironment()).toBe('PRODUCTION');
  });
  it('is STAGING on the staging stack and on a local server', () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'staging';
    expect(serverEnvironment()).toBe('STAGING');
    process.env.NODE_ENV = 'development';
    delete process.env.APP_ENV;
    expect(serverEnvironment()).toBe('STAGING');
  });
});

describe('built-in databases', () => {
  it('reach Duncit’s and Lite’s production and staging databases from the production server, over its own connection string', () => {
    productionServer();
    expect(builtinDatabaseEntry('production')).toEqual({ id: 'production', name: 'Duncit database · Production (test)', config: { uri: URI, database: 'test' } });
    expect(builtinDatabaseEntry('staging')).toEqual({ id: 'staging', name: 'Duncit database · Staging (duncit-staging)', config: { uri: URI, database: 'duncit-staging' } });
    expect(builtinDatabaseEntry('lite-production')).toEqual({ id: 'lite-production', name: 'Duncit Lite database · Production (duncit-lite)', config: { uri: URI, database: 'duncit-lite' } });
    expect(builtinDatabaseEntry('lite-staging')).toEqual({ id: 'lite-staging', name: 'Duncit Lite database · Staging (duncit-lite-staging)', config: { uri: URI, database: 'duncit-lite-staging' } });
  });
  it('reach only the staging databases from the staging server, never production', () => {
    stagingServer();
    expect(['staging', 'lite-staging', 'production', 'lite-production'].map(databaseOf)).toEqual(['duncit-staging', 'duncit-lite-staging', null, null]);
  });
  it('never show production data as staging when a staging pin is missing or names a production database', () => {
    productionServer();
    process.env.DATA_CLONE_TARGET_DB = 'test';
    process.env.STAGING_LITE_MONGO_DB_NAME = 'duncit-lite';
    expect([databaseOf('staging'), databaseOf('lite-staging')]).toEqual([null, null]);
    process.env.DATA_CLONE_TARGET_DB = 'duncit-lite';
    process.env.STAGING_LITE_MONGO_DB_NAME = 'test';
    expect([databaseOf('staging'), databaseOf('lite-staging')]).toEqual([null, null]);
    delete process.env.DATA_CLONE_TARGET_DB;
    delete process.env.STAGING_LITE_MONGO_DB_NAME;
    expect([databaseOf('staging'), databaseOf('lite-staging')]).toEqual([null, null]);
    expect([databaseOf('production'), databaseOf('lite-production')]).toEqual(['test', 'duncit-lite']);
  });
  it('leave Lite out when its name is missing or is Duncit’s own database', () => {
    stagingServer();
    delete process.env.LITE_MONGO_DB_NAME;
    expect(databaseOf('lite-staging')).toBeNull();
    process.env.LITE_MONGO_DB_NAME = 'duncit-staging';
    expect(databaseOf('lite-staging')).toBeNull();
    expect(databaseOf('staging')).toBe('duncit-staging');
  });
  it('are unavailable without MONGO_URI, or before the database is connected', () => {
    productionServer();
    delete process.env.MONGO_URI;
    expect(builtinDatabaseEntry('production')).toBeNull();
    process.env.MONGO_URI = URI;
    delete connection.db;
    expect(builtinDatabaseEntry('production')).toBeNull();
  });
  it('map each reserved id to its environment, and the older `server` id to this server’s own Duncit database', () => {
    productionServer();
    expect(['production', 'staging', 'lite-production', 'lite-staging', 'server'].map(builtinDatabaseEnvironment)).toEqual(['PRODUCTION', 'STAGING', 'PRODUCTION', 'STAGING', 'PRODUCTION']);
    expect(builtinDatabase('server')?.id).toBe('production');
    stagingServer();
    expect(builtinDatabase('server')?.id).toBe('staging');
    for (const id of ['duncit', 'oauth', '64b7f0c2a1b2c3d4e5f60718', 'PRODUCTION', 'lite', '']) expect(builtinDatabaseEnvironment(id)).toBeNull();
  });
});

describe('built-in sources as options', () => {
  it('offer every reachable database, none of them the default, each in its own environment', () => {
    productionServer();
    expect(builtinEntryOptions('MONGODB')).toEqual([
      expect.objectContaining({ id: 'staging', environment: 'STAGING', builtin: true, is_default: false }),
      expect.objectContaining({ id: 'production', environment: 'PRODUCTION', builtin: true, is_default: false }),
      expect.objectContaining({ id: 'lite-staging', environment: 'STAGING', builtin: true, is_default: false }),
      expect.objectContaining({ id: 'lite-production', environment: 'PRODUCTION', builtin: true, is_default: false }),
    ]);
    stagingServer();
    expect(builtinEntryOptions('MONGODB').map((o) => o.id)).toEqual(['staging', 'lite-staging']);
  });
  it('offer Duncit MCP as the default MCP source in this server’s environment, and nothing for Slack, GitHub or Gmail', () => {
    productionServer();
    expect(builtinEntryOptions('MCP')).toEqual([expect.objectContaining({ id: 'duncit', builtin: true, is_default: true, environment: 'PRODUCTION' })]);
    for (const kind of ['SLACK', 'GITHUB', 'GMAIL'] as const) expect(builtinEntryOptions(kind)).toEqual([]);
  });
  it('recognise a reserved id only for its own kind, with the environment its data belongs to', () => {
    productionServer();
    expect(isBuiltinEntry('MONGODB', 'staging')).toBe(true);
    expect(isBuiltinEntry('MONGODB', 'lite-production')).toBe(true);
    expect(isBuiltinEntry('MONGODB', 'server')).toBe(true);
    expect(isBuiltinEntry('MCP', 'duncit')).toBe(true);
    expect(isBuiltinEntry('MCP', 'staging')).toBe(false);
    expect(isBuiltinEntry('MONGODB', 'duncit')).toBe(false);
    expect(isBuiltinEntry('SLACK', 'duncit')).toBe(false);
    expect(builtinEnvironment('MONGODB', 'lite-staging')).toBe('STAGING');
    expect(builtinEnvironment('MCP', 'duncit')).toBe('PRODUCTION');
  });
});

describe('connector input: credential ids', () => {
  const input = (env_entry_id: string) => ({ kind: 'MONGODB', name: 'Pods', environment: 'STAGING', env_entry_id, config: {} });
  it('accepts an entry id, the reserved ids, and empty (left to the per-kind checks)', async () => {
    for (const id of ['64b7f0c2a1b2c3d4e5f60718', 'server', 'production', 'staging', 'lite-production', 'lite-staging', 'duncit', 'oauth', '']) {
      await expect(validate(connectorInputSchema, input(id))).resolves.toMatchObject({ env_entry_id: id });
    }
  });
  it('refuses anything else', async () => {
    for (const id of ['admin', '64b7f0c2', '../server', 'server;drop']) await expect(validate(connectorInputSchema, input(id))).rejects.toThrow();
  });
  it('lets a Gmail connector name its connected account, and only by id', async () => {
    const base = { query: 'in:inbox', max_threads: 100, include_attachments: false, history_days: 30 };
    await expect(validate(CONFIG_SCHEMAS.GMAIL, { ...base, account_id: '64b7f0c2a1b2c3d4e5f60718' })).resolves.toMatchObject({ account_id: '64b7f0c2a1b2c3d4e5f60718' });
    await expect(validate(CONFIG_SCHEMAS.GMAIL, { ...base, account_id: 'someone@example.com' })).rejects.toThrow();
  });
  it('allows up to 1000 Slack channels (the All option) and refuses more', async () => {
    const channels = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `C${String(i).padStart(8, '0')}`, name: `c${i}` }));
    await expect(validate(CONFIG_SCHEMAS.SLACK, { channels: channels(1000) })).resolves.toBeTruthy();
    await expect(validate(CONFIG_SCHEMAS.SLACK, { channels: channels(1001) })).rejects.toThrow();
  });
});

describe('Google OAuth state purposes', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'unit-test-secret';
  });
  it('a state verifies only for the flow it was signed for', () => {
    const intel = signOAuthState('user-1', INTEL_GMAIL_PURPOSE);
    expect(verifyOAuthState(intel, INTEL_GMAIL_PURPOSE)).toBe('user-1');
    expect(verifyOAuthState(intel)).toBeNull();
    const mail = signOAuthState('user-2');
    expect(verifyOAuthState(mail)).toBe('user-2');
    expect(verifyOAuthState(mail, INTEL_GMAIL_PURPOSE)).toBeNull();
  });
  it('tells the callback which flow a state belongs to, and nothing for a forged or expired one', () => {
    expect(oauthStatePurpose(signOAuthState('u', INTEL_GMAIL_PURPOSE))).toBe(INTEL_GMAIL_PURPOSE);
    expect(oauthStatePurpose(signOAuthState('u'))).toBe(MAIL_AUTOMATION_PURPOSE);
    expect(oauthStatePurpose(jwt.sign({ uid: 'u', purpose: INTEL_GMAIL_PURPOSE }, 'another-secret'))).toBeNull();
    expect(oauthStatePurpose(jwt.sign({ uid: 'u', purpose: INTEL_GMAIL_PURPOSE }, 'unit-test-secret', { expiresIn: -10 }))).toBeNull();
    expect(oauthStatePurpose('not-a-token')).toBeNull();
  });
});

describe('isChatModel (the AI Models picker)', () => {
  it('keeps chat models', () => {
    for (const id of ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'o3-mini', 'o4-mini', 'chatgpt-4o-latest']) expect(isChatModel(id)).toBe(true);
  });
  it('drops audio, realtime, speech, image, embedding, moderation and other non-chat models', () => {
    for (const id of ['gpt-4o-audio-preview', 'gpt-4o-realtime-preview', 'gpt-4o-mini-tts', 'gpt-4o-transcribe', 'gpt-image-1', 'text-embedding-3-small', 'omni-moderation-latest', 'dall-e-3', 'whisper-1', 'gpt-4o-search-preview', 'gpt-3.5-turbo-instruct', 'babbage-002']) {
      expect(isChatModel(id)).toBe(false);
    }
  });
});
