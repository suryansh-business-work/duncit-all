/**
 * Connector input: where the credentials come from is settled on the server,
 * whatever the client sent — a built-in database keeps its own environment and
 * database, Duncit MCP takes this server's environment, a Google-connected
 * mailbox is BOTH, an entry must exist, and the auto-connected sources can be
 * neither added by hand, moved nor deleted.
 */
import { IntelGmailAccountModel } from '../../connectors/gmail/gmailAccount.model';
import { entryOptions, resolveEntry } from '../../connectors/intel.credentials';
import { assertCredentialChange, assertDeletable, credentialNames, parseConnectorInput } from '../../connectors/intelConnector.input';

jest.mock('../../connectors/gmail/gmailAccount.model', () => ({ IntelGmailAccountModel: { exists: jest.fn(), find: jest.fn() } }));
jest.mock('../../connectors/intel.credentials', () => ({ resolveEntry: jest.fn(), entryOptions: jest.fn() }));

const ACCOUNT = '64b7f0c2a1b2c3d4e5f60718';
const ENTRY = '64b7f0c2a1b2c3d4e5f60719';
const OTHER_ENTRY = '64b7f0c2a1b2c3d4e5f6071a';
const exists = IntelGmailAccountModel.exists as unknown as jest.Mock;
const findAccounts = IntelGmailAccountModel.find as unknown as jest.Mock;
const resolve = resolveEntry as jest.Mock;
const options = entryOptions as jest.Mock;

const mongo = { database: 'duncit', collections: ['pods'], access_mode: 'READ_ONLY' };
const gmail = { query: 'in:inbox', max_threads: 100, include_attachments: false, history_days: 30 };

const errorsOf = (error: unknown): string[] => ((error as { extensions?: { errors?: string[] } }).extensions?.errors ?? []).map(String);

/** The field messages a refusal carries. */
async function refusal(promise: Promise<unknown>): Promise<string[]> {
  try {
    await promise;
  } catch (error) {
    return errorsOf(error);
  }
  throw new Error('expected a refusal');
}

function syncRefusal(fn: () => void): string[] {
  try {
    fn();
  } catch (error) {
    return errorsOf(error);
  }
  throw new Error('expected a refusal');
}

const ENV_KEYS = ['NODE_ENV', 'APP_ENV', 'MONGO_URI', 'MONGO_DB_NAME', 'LITE_MONGO_DB_NAME'] as const;
const saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  // A staging server: it reaches its own database and never production's.
  process.env.NODE_ENV = 'test';
  delete process.env.APP_ENV;
  process.env.MONGO_URI = 'mongodb://duncit-mongo:27017/?replicaSet=rs0';
  process.env.MONGO_DB_NAME = 'duncit-staging';
  process.env.LITE_MONGO_DB_NAME = 'duncit-lite-staging';
});
afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('parseConnectorInput', () => {
  it('pins a built-in database to its own environment and this server’s database name, whatever was sent', async () => {
    const data = await parseConnectorInput({ kind: 'MONGODB', name: 'Staging database', environment: 'PRODUCTION', env_entry_id: 'staging', config: { ...mongo, database: 'test' } });
    expect(data).toMatchObject({ env_entry_id: 'staging', environment: 'STAGING', config: { database: '', collections: ['pods'], access_mode: 'READ_ONLY' } });
    expect(resolve).not.toHaveBeenCalled();
  });

  it('spells out which collections a database allows, for a console from before that choice too', async () => {
    const built = (config: Record<string, unknown>) => parseConnectorInput({ kind: 'MONGODB', name: 'Staging database', environment: 'STAGING', env_entry_id: 'staging', config });
    expect((await built({ ...mongo, collections: [] })).config).toMatchObject({ collection_mode: 'AUTO', collections: [], excluded_collections: [] });
    expect((await built(mongo)).config).toMatchObject({ collection_mode: 'CUSTOM', collections: ['pods'] });
    expect((await built({ ...mongo, collection_mode: 'CUSTOM', collections: [] })).config).toMatchObject({ collection_mode: 'CUSTOM' });
    expect((await built({ ...mongo, collection_mode: 'AUTO', excluded_collections: ['users'] })).config).toMatchObject({ collection_mode: 'AUTO', excluded_collections: ['users'] });
    resolve.mockResolvedValue({ id: ENTRY, name: 'Analytics', config: {} });
    expect((await parseConnectorInput({ kind: 'MONGODB', name: 'Other', environment: 'STAGING', env_entry_id: ENTRY, config: { ...mongo, collections: [] } })).config).toMatchObject({ collection_mode: 'CUSTOM' });
  });

  it('refuses a protected collection, and changes on automatic collections', async () => {
    const input = (config: Record<string, unknown>) => parseConnectorInput({ kind: 'MONGODB', name: 'Staging database', environment: 'STAGING', env_entry_id: 'staging', config });
    expect(await refusal(input({ ...mongo, collections: ['pods', 'otpchallenges'] }))).toEqual(['config.collections: "otpchallenges" cannot be allowed, because sign-in data is always protected.']);
    expect(await refusal(input({ ...mongo, collection_mode: 'AUTO', access_mode: 'READ_WRITE' }))).toEqual(['config.access_mode: Automatic collections can only be read. Choose collections to allow changes.']);
    await expect(input({ ...mongo, collection_mode: 'CUSTOM', access_mode: 'READ_WRITE' })).resolves.toBeTruthy();
  });

  it('moves the older `server` id onto this server’s own database', async () => {
    const data = await parseConnectorInput({ kind: 'MONGODB', name: 'Duncit DB', environment: 'PRODUCTION', env_entry_id: 'server', config: mongo });
    expect(data).toMatchObject({ env_entry_id: 'staging', environment: 'STAGING' });
  });

  it('pins Duncit Lite’s database the same way', async () => {
    const data = await parseConnectorInput({ kind: 'MONGODB', name: 'Lite', environment: 'PRODUCTION', env_entry_id: 'lite-staging', config: { ...mongo, database: 'duncit-staging' } });
    expect(data).toMatchObject({ env_entry_id: 'lite-staging', environment: 'STAGING', config: { database: '' } });
  });

  it('refuses a built-in database this server cannot reach', async () => {
    for (const id of ['production', 'lite-production']) {
      const errors = await refusal(parseConnectorInput({ kind: 'MONGODB', name: 'Production database', environment: 'PRODUCTION', env_entry_id: id, config: mongo }));
      expect(errors).toEqual(['env_entry_id: This server cannot reach that database.']);
    }
  });

  it('fixes Duncit MCP to this server’s environment without looking up an entry', async () => {
    const data = await parseConnectorInput({ kind: 'MCP', name: 'Duncit MCP', environment: 'BOTH', env_entry_id: 'duncit', config: {} });
    expect(data).toMatchObject({ env_entry_id: 'duncit', environment: 'STAGING' });
    expect(resolve).not.toHaveBeenCalled();
  });

  it('points a Gmail connector at its connected account, environment BOTH', async () => {
    exists.mockResolvedValue({ _id: ACCOUNT });
    const data = await parseConnectorInput({ kind: 'GMAIL', name: 'team@duncit.test', environment: 'STAGING', env_entry_id: '', config: { ...gmail, account_id: ACCOUNT } });
    expect(data).toMatchObject({ env_entry_id: 'oauth', environment: 'BOTH', config: { account_id: ACCOUNT } });
    expect(exists).toHaveBeenCalledWith({ _id: ACCOUNT });
  });

  it('refuses a Gmail account that is no longer connected', async () => {
    exists.mockResolvedValue(null);
    const errors = await refusal(parseConnectorInput({ kind: 'GMAIL', name: 'gone', environment: 'BOTH', env_entry_id: 'oauth', config: { ...gmail, account_id: ACCOUNT } }));
    expect(errors[0]).toMatch(/^config\.account_id: /);
  });

  it('accepts an active Tech portal entry of the right kind, keeping its typed database', async () => {
    resolve.mockResolvedValue({ id: ENTRY, name: 'Analytics', config: {} });
    const data = await parseConnectorInput({ kind: 'MONGODB', name: 'Analytics', environment: 'PRODUCTION', env_entry_id: ENTRY, config: mongo });
    expect(data).toMatchObject({ env_entry_id: ENTRY, environment: 'PRODUCTION', config: { database: 'duncit' } });
    expect(resolve).toHaveBeenCalledWith('MONGODB', ENTRY);
  });

  it('refuses a missing or inactive entry with a field message', async () => {
    resolve.mockResolvedValue(null);
    const errors = await refusal(parseConnectorInput({ kind: 'SLACK', name: 'Team', environment: 'BOTH', env_entry_id: ENTRY, config: { channels: [] } }));
    expect(errors[0]).toMatch(/^env_entry_id: /);
  });

  it('refuses "both environments" for a database', async () => {
    await expect(parseConnectorInput({ kind: 'MONGODB', name: 'X', environment: 'BOTH', env_entry_id: 'staging', config: mongo })).rejects.toThrow();
  });

  it('refuses a new database typed in by an older console, and says where databases come from now', async () => {
    const conn = { type: 'ATLAS', uri: 'mongodb+srv://u:p@cluster0.x.mongodb.net/' };
    const errors = await refusal(parseConnectorInput({ kind: 'MONGODB', name: 'Atlas', environment: 'STAGING', env_entry_id: '', config: { ...mongo, new_connection: conn } }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^config\.new_connection: .*connected automatically.*Tech › Environment/);
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe('assertCredentialChange', () => {
  it('refuses adding a built-in database or Duncit MCP by hand, and allows a Tech portal entry', () => {
    expect(syncRefusal(() => assertCredentialChange('MONGODB', null, 'staging'))[0]).toMatch(/^env_entry_id: This source is connected automatically/);
    expect(syncRefusal(() => assertCredentialChange('MONGODB', null, 'server'))[0]).toMatch(/^env_entry_id: /);
    expect(syncRefusal(() => assertCredentialChange('MCP', null, 'duncit'))[0]).toMatch(/^env_entry_id: /);
    expect(() => assertCredentialChange('MONGODB', null, ENTRY)).not.toThrow();
    expect(() => assertCredentialChange('MCP', null, ENTRY)).not.toThrow();
  });

  it('keeps a built-in card on its own source, the older id included', () => {
    expect(() => assertCredentialChange('MONGODB', 'staging', 'staging')).not.toThrow();
    expect(() => assertCredentialChange('MONGODB', 'server', 'staging')).not.toThrow();
    expect(() => assertCredentialChange('MCP', 'duncit', 'duncit')).not.toThrow();
    expect(syncRefusal(() => assertCredentialChange('MONGODB', 'staging', ENTRY))[0]).toMatch(/^env_entry_id: A built-in card stays on its own source/);
    expect(syncRefusal(() => assertCredentialChange('MONGODB', 'staging', 'production'))[0]).toMatch(/^env_entry_id: /);
    expect(syncRefusal(() => assertCredentialChange('MONGODB', 'staging', 'lite-staging'))[0]).toMatch(/^env_entry_id: /);
    expect(() => assertCredentialChange('MONGODB', 'lite-staging', 'lite-staging')).not.toThrow();
    expect(syncRefusal(() => assertCredentialChange('MCP', 'duncit', ENTRY))[0]).toMatch(/^env_entry_id: /);
  });

  it('refuses turning another card into a built-in one, and lets it move between entries', () => {
    expect(syncRefusal(() => assertCredentialChange('MONGODB', ENTRY, 'staging'))[0]).toMatch(/^env_entry_id: /);
    expect(syncRefusal(() => assertCredentialChange('MCP', ENTRY, 'duncit'))[0]).toMatch(/^env_entry_id: /);
    expect(() => assertCredentialChange('MONGODB', ENTRY, OTHER_ENTRY)).not.toThrow();
    expect(() => assertCredentialChange('SLACK', ENTRY, OTHER_ENTRY)).not.toThrow();
  });
});

describe('assertDeletable', () => {
  it('refuses deleting a built-in database or Duncit MCP, and allows every other card', () => {
    for (const c of [{ kind: 'MONGODB', env_entry_id: 'production' }, { kind: 'MONGODB', env_entry_id: 'lite-staging' }, { kind: 'MONGODB', env_entry_id: 'server' }, { kind: 'MCP', env_entry_id: 'duncit' }] as const) {
      expect(syncRefusal(() => assertDeletable(c))).toEqual(['id: This source is built in. Switch the card off instead of deleting it.']);
    }
    for (const c of [{ kind: 'MONGODB', env_entry_id: ENTRY }, { kind: 'MCP', env_entry_id: ENTRY }, { kind: 'GMAIL', env_entry_id: 'oauth' }, { kind: 'SLACK', env_entry_id: 'duncit' }] as const) {
      expect(() => assertDeletable(c)).not.toThrow();
    }
  });
});

describe('credentialNames', () => {
  it('names entries, built-in sources and connected mailboxes', async () => {
    options.mockResolvedValue([{ id: ENTRY, name: 'Analytics' }]);
    findAccounts.mockReturnValue({ lean: () => Promise.resolve([{ _id: ACCOUNT, email: 'team@duncit.test' }]) });
    const rows = [
      { kind: 'MONGODB', env_entry_id: ENTRY, config: {} },
      { kind: 'MONGODB', env_entry_id: 'staging', config: {} },
      { kind: 'MONGODB', env_entry_id: 'lite-staging', config: {} },
      { kind: 'MCP', env_entry_id: 'duncit', config: {} },
      { kind: 'GMAIL', env_entry_id: 'oauth', config: { account_id: ACCOUNT } },
    ] as const;
    const nameOf = await credentialNames([...rows]);
    expect(rows.map((r) => nameOf(r))).toEqual(['Analytics', 'Duncit database · Staging (duncit-staging)', 'Duncit Lite database · Staging (duncit-lite-staging)', 'Duncit MCP', 'team@duncit.test']);
    expect(nameOf({ kind: 'SLACK', env_entry_id: 'unknown', config: {} })).toBe('');
    expect(nameOf({ kind: 'MONGODB', env_entry_id: 'production', config: {} })).toBe('');
  });
});
