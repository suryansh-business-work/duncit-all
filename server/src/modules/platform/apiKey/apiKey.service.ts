import { createHash, randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { Types } from 'mongoose';
import { ALLOWED_API_KEY_SCOPES, ApiKeyModel, DEFAULT_API_KEY_SCOPES, type IApiKey } from './apiKey.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';

function fail(code: string, msg: string): never {
  throw new GraphQLError(msg, { extensions: { code } });
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const MAX_NAME_LENGTH = 80;
const KEY_PREFIX_LENGTH = 10;

/** Allowlists for the shared table engine (myApiKeysTable — DUNCIT TABLE CONTRACT v1). */
const API_KEY_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'key_prefix'],
  sortFields: {
    name: 'name',
    key_prefix: 'key_prefix',
    scopes: 'scopes',
    created_at: 'created_at',
    last_used_at: 'last_used_at',
    revoked_at: 'revoked_at',
    // The Active / Revoked column reads revoked_at: active keys (null) order first.
    status: 'revoked_at',
  },
  filterFields: {
    name: { type: 'string' },
    key_prefix: { type: 'string' },
    scopes: { type: 'string' },
    created_at: { type: 'date' },
    last_used_at: { type: 'date' },
    revoked_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** Public shape — never includes key_hash. The raw key only exists in create(). */
const toPub = (k: IApiKey) => ({
  id: String(k._id),
  name: k.name,
  key_prefix: k.key_prefix,
  owner_user_id: String(k.owner_user_id),
  scopes: k.scopes,
  last_used_at: k.last_used_at ? k.last_used_at.toISOString() : null,
  revoked_at: k.revoked_at ? k.revoked_at.toISOString() : null,
  created_at: k.created_at.toISOString(),
});

export const apiKeyService = {
  toPub,

  /** Generates a `dk_live_…` key; only its SHA-256 hash is persisted. The raw
   * key is returned exactly once — it can never be recovered afterwards. */
  async create(ownerId: string, name: string, scopes?: readonly string[] | null) {
    const trimmed = name.trim();
    if (!trimmed) fail('BAD_USER_INPUT', 'Key name is required');
    if (trimmed.length > MAX_NAME_LENGTH) {
      fail('BAD_USER_INPUT', `Key name must be ${MAX_NAME_LENGTH} characters or less`);
    }
    // No scopes keeps the old behaviour: the full venue API.
    const picked = scopes?.length ? [...new Set(scopes.map((scope) => scope.trim()))] : [...DEFAULT_API_KEY_SCOPES];
    const unknown = picked.filter((scope) => !ALLOWED_API_KEY_SCOPES.includes(scope));
    if (unknown.length) fail('BAD_USER_INPUT', `Unknown scope: ${unknown.join(', ')}`);
    const rawKey = `dk_live_${randomBytes(24).toString('hex')}`;
    const doc = await ApiKeyModel.create({
      name: trimmed,
      key_hash: sha256(rawKey),
      key_prefix: rawKey.slice(0, KEY_PREFIX_LENGTH),
      owner_user_id: new Types.ObjectId(ownerId),
      scopes: picked,
    });
    return { raw_key: rawKey, pub: toPub(doc) };
  },

  async listForOwner(ownerId: string) {
    const docs = await ApiKeyModel.find({ owner_user_id: new Types.ObjectId(ownerId) }).sort({
      created_at: -1,
    });
    return docs.map(toPub);
  },

  /** Server-side table page for myApiKeysTable. The owner scope lives in the
   * baseFilter, so client-supplied filters can never widen it to other users. */
  async tableForOwner(ownerId: string, input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IApiKey>(
      ApiKeyModel,
      { owner_user_id: new Types.ObjectId(ownerId) },
      input,
      API_KEY_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /** Owner-scoped revoke — a revoked key immediately stops verifying. */
  async revoke(id: string, ownerId: string) {
    if (!Types.ObjectId.isValid(id)) fail('BAD_USER_INPUT', 'Invalid key id');
    const doc = await ApiKeyModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        owner_user_id: new Types.ObjectId(ownerId),
        revoked_at: null,
      },
      { $set: { revoked_at: new Date() } },
      { new: true }
    );
    if (!doc) fail('NOT_FOUND', 'API key not found or already revoked');
    return toPub(doc);
  },

  /** Hash lookup of a non-revoked key. Bumps last_used_at fire-and-forget so
   * the hot path never waits on the bookkeeping write. */
  async verify(rawKey: string): Promise<IApiKey | null> {
    const trimmed = rawKey.trim();
    if (!trimmed) return null;
    const doc = await ApiKeyModel.findOne({ key_hash: sha256(trimmed), revoked_at: null });
    if (!doc) return null;
    ApiKeyModel.updateOne({ _id: doc._id }, { $set: { last_used_at: new Date() } })
      .exec()
      .catch((err) =>
        logs.server.error('apiKey', 'verify', {
          error: err,
          msg: 'last_used_at update failed',
        })
      );
    return doc;
  },
};
