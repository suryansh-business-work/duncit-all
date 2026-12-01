import { describe, expect, it } from 'vitest';
import type { IntelConnector } from '@duncit/gql-types';
import { EMPTY_CONFIG, isBuiltinSource, makeConnectorSchema, toConnectorValues } from './connector-form.types';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}(${JSON.stringify(options.vars)})` : key);
const base = { name: 'Staging DB', environment: 'STAGING', env_entry_id: '65a1b2c3d4e5f6a7b8c9d0e1', enabled: true };
const issues = (kind: Parameters<typeof makeConnectorSchema>[1], values: Record<string, unknown>) => {
  const result = makeConnectorSchema(t, kind).safeParse(values);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('connector form validation', () => {
  it('accepts a read-only MongoDB connection on permitted collections', () => {
    expect(issues('MONGODB', { ...base, config: { database: 'duncit', collection_mode: 'CUSTOM', collections: ['pods', 'clubs'], excluded_collections: [], access_mode: 'READ_ONLY' } })).toEqual([]);
  });

  it('refuses a MongoDB connection for both environments, system collections and a missing entry', () => {
    expect(issues('MONGODB', { ...base, environment: 'BOTH', config: EMPTY_CONFIG.MONGODB })).toEqual(['environment: intel.settings.connectors.mongoOneEnv']);
    expect(issues('MONGODB', { ...base, config: { ...EMPTY_CONFIG.MONGODB, collections: ['system.users'] } })).toEqual(['config.collections.0: intel.settings.connectors.collectionInvalid']);
    expect(issues('MONGODB', { ...base, env_entry_id: '', config: EMPTY_CONFIG.MONGODB })).toEqual(['env_entry_id: intel.settings.connectors.entryRequired']);
  });

  it('lets automatic collections only be read, and chosen ones be changed', () => {
    const config = { ...EMPTY_CONFIG.MONGODB, collection_mode: 'AUTO', excluded_collections: ['users'] };
    expect(issues('MONGODB', { ...base, config })).toEqual([]);
    expect(issues('MONGODB', { ...base, config: { ...config, access_mode: 'READ_WRITE' } })).toEqual(['config.access_mode: intel.settings.connectors.autoReadOnly']);
    expect(issues('MONGODB', { ...base, config: { ...config, collection_mode: 'CUSTOM', access_mode: 'READ_WRITE' } })).toEqual([]);
    expect(issues('MONGODB', { ...base, config: { ...config, excluded_collections: ['system.users'] } })).toEqual(['config.excluded_collections.0: intel.settings.connectors.collectionInvalid']);
    expect(issues('MONGODB', { ...base, config: { ...config, collection_mode: 'EVERYTHING' } })).toHaveLength(1);
  });

  it('lets non-database sources cover both environments', () => {
    expect(issues('SLACK', { ...base, environment: 'BOTH', config: EMPTY_CONFIG.SLACK })).toEqual([]);
    expect(issues('MCP', { ...base, environment: 'BOTH', config: {} })).toEqual([]);
  });

  it('needs at least one GitHub repository with valid owner, name and branch', () => {
    expect(issues('GITHUB', { ...base, config: { repos: [] } })).toEqual(['config.repos: intel.settings.connectors.repoRequired']);
    const repo = { owner: 'duncit', repo: 'duncit-all', branch: 'staging', code: true, docs: true, issues: true, prs: true, commits: true };
    expect(issues('GITHUB', { ...base, config: { repos: [repo] } })).toEqual([]);
    expect(issues('GITHUB', { ...base, config: { repos: [{ ...repo, owner: 'a/b', branch: 'bad branch' }] } })).toEqual(['config.repos.0.owner: intel.settings.connectors.githubName', 'config.repos.0.branch: intel.settings.connectors.branchInvalid']);
  });

  it('bounds Gmail thread counts', () => {
    expect(issues('GMAIL', { ...base, config: { ...EMPTY_CONFIG.GMAIL, max_threads: 5 } })).toEqual(['config.max_threads: intel.settings.common.min({"min":10})']);
  });
});

describe('toConnectorValues', () => {
  it('starts a new MongoDB connection on staging and other sources on both', () => {
    expect(toConnectorValues('MONGODB', null).environment).toBe('STAGING');
    expect(toConnectorValues('SLACK', null).environment).toBe('BOTH');
  });

  it('fills a saved connector over the defaults and survives unreadable options', () => {
    const saved = { name: 'Prod', environment: 'PRODUCTION', env_entry_id: 'e1', enabled: false, config: '{"database":"duncit"}' } as IntelConnector;
    expect(toConnectorValues('MONGODB', saved).config).toEqual({ ...EMPTY_CONFIG.MONGODB, database: 'duncit' });
    expect(toConnectorValues('MONGODB', { ...saved, config: '{bad' }).config).toEqual(EMPTY_CONFIG.MONGODB);
  });
});

describe('built-in sources', () => {
  const staging = { __typename: 'IntelEntryOption', id: 'staging', name: 'Duncit database · Staging (duncit-staging)', description: '', is_default: false, last_test_ok: null, environment: 'STAGING', builtin: true } as const;
  const duncitMcp = { __typename: 'IntelEntryOption', id: 'duncit', name: 'Duncit MCP', description: '', is_default: true, last_test_ok: null, environment: 'PRODUCTION', builtin: true } as const;
  const entry = { __typename: 'IntelEntryOption', id: '65a1b2c3d4e5f6a7b8c9d0e1', name: 'Analytics', description: '', is_default: false, last_test_ok: true, environment: null, builtin: false } as const;

  it('never starts a new connector on a built-in source — those are already connected', () => {
    expect(toConnectorValues('MONGODB', null, [staging, entry])).toMatchObject({ env_entry_id: entry.id, environment: 'STAGING' });
    expect(toConnectorValues('MCP', null, [duncitMcp])).toMatchObject({ env_entry_id: '', environment: 'BOTH' });
    expect(toConnectorValues('MCP', null, [duncitMcp, { ...entry, is_default: true }, { ...entry, id: '65a1b2c3d4e5f6a7b8c9d0e2' }])).toMatchObject({ env_entry_id: entry.id });
  });

  it('starts other sources on the default entry, or the only one', () => {
    expect(toConnectorValues('SLACK', null, [{ ...entry, is_default: true }])).toMatchObject({ env_entry_id: entry.id, environment: 'BOTH' });
    expect(toConnectorValues('GITHUB', null, [entry])).toMatchObject({ env_entry_id: entry.id });
    expect(toConnectorValues('GITHUB', null, [])).toMatchObject({ env_entry_id: '' });
  });

  it('knows a built-in source only from the server’s entry options', () => {
    expect(isBuiltinSource('staging', [staging, entry])).toBe(true);
    expect(isBuiltinSource('duncit', [duncitMcp])).toBe(true);
    expect(isBuiltinSource(entry.id, [staging, entry])).toBe(false);
    expect(isBuiltinSource('staging', [])).toBe(false);
    expect(isBuiltinSource('staging', [{ ...staging, builtin: false }])).toBe(false);
  });

  it('keeps a built-in database card on its saved source and environment', () => {
    const saved = { name: 'Staging database', environment: 'STAGING', env_entry_id: 'staging', enabled: true, config: '{"database":"","collection_mode":"AUTO","collections":["pods"],"access_mode":"READ_ONLY"}' } as IntelConnector;
    expect(toConnectorValues('MONGODB', saved, [staging])).toEqual({ name: 'Staging database', environment: 'STAGING', env_entry_id: 'staging', enabled: true, config: { database: '', collection_mode: 'AUTO', collections: ['pods'], excluded_collections: [], access_mode: 'READ_ONLY' } });
    expect(issues('MONGODB', toConnectorValues('MONGODB', saved, [staging]))).toEqual([]);
  });
});
