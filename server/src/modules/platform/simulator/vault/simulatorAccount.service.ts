import { Types } from 'mongoose';
import { z } from 'zod';
import { inSequence } from '@utils/in-sequence';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { ROLES } from '@modules/access/user/user.constants';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import { OBJECT_ID, SIMULATOR_AUTH_TYPES, SIMULATOR_ENVIRONMENTS } from '../simulator.constants';
import { badInput, conflict, idOrNotFound, notFound } from '../simulator.errors';
import { isAssigned, visibleTo } from './simulatorAccount.access';
import { ACCOUNT_OPERATIONS, SimulatorAccountModel, type ISimulatorAccount } from './simulatorAccount.model';
import { ALL_APPLICATIONS, accountsFor } from './simulatorAccount.place';
import { hintOf, toAccountPub, type AccountPub } from './simulatorAccount.pub';
import { currentVaultKeyId, hasDedicatedVaultKey, openVaultValue, sealVaultValue, vaultKeyIdOf } from './simulatorVault.crypto';

/** Allowlists for the shared table engine (simulatorAccountsTable). */
export const ACCOUNT_TABLE: TableEntityConfig = {
  searchFields: ['label', 'role_label', 'application_key', 'identifier_hint'],
  sortFields: {
    label: 'label',
    application_key: 'application_key',
    environment: 'environment',
    role_label: 'role_label',
    status: 'status',
    expires_at: 'expires_at',
    rotated_at: 'rotated_at',
    last_used_at: 'last_used_at',
    last_success_at: 'last_success_at',
    last_failure_at: 'last_failure_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    label: { type: 'string' },
    application_key: { type: 'string' },
    environment: { type: 'enum' },
    role_label: { type: 'string' },
    auth_type: { type: 'enum' },
    status: { type: 'enum' },
    ai_allowed: { type: 'boolean' },
    last_used_at: { type: 'date' },
    expires_at: { type: 'date' },
  },
  defaultSort: { label: 1 },
};

const userIds = z.array(z.string().regex(OBJECT_ID, 'Pick people from the list')).max(100).default([]);
const roleList = z.array(z.enum(ROLES as readonly [string, ...string[]])).max(40);
const roles = roleList.default([]);

const metadata = z.object({
  label: z.string().trim().min(3).max(80),
  application_key: z.string().trim().min(2).max(40),
  environment: z.enum(SIMULATOR_ENVIRONMENTS),
  /** Deprecated: the console no longer asks. Older clients still send it; an update without it keeps the stored one. */
  role_label: z.string().trim().max(60).optional(),
  /** Deprecated: the roles are read from the application after sign-in. Kept for older clients, like role_label. */
  expected_roles: roleList.optional(),
  auth_type: z.enum(SIMULATOR_AUTH_TYPES),
  phone_extension: z.string().trim().regex(/^(?:\+?\d{1,4})?$/, 'Use a country code such as 91').default(''),
  allowed_operations: z.array(z.enum(ACCOUNT_OPERATIONS)).min(1),
  ai_allowed: z.boolean().default(false),
  expires_at: z.iso.datetime({ offset: true }).nullish(),
  rotate_every_days: z.number().int().min(0).max(365).default(0),
  notes: z.string().trim().max(500).default(''),
});

/**
 * The vault keeps passwords that already exist, so it applies no password policy:
 * any non-empty value is kept exactly as typed, never trimmed or shortened.
 */
const signInDetails = z.object({
  identifier: z.string().trim().max(200).default(''),
  password: z.string().max(200).default(''),
});

const createInput = metadata.extend(signInDetails.shape);
const accessInput = z.object({ owner_id: z.string().regex(OBJECT_ID, 'Pick a person'), authorized_user_ids: userIds, authorized_roles: roles });
const revokeInput = z.object({ reason: z.string().trim().min(4).max(300) });

type Metadata = z.infer<typeof metadata>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\d{6,15}$/;

function assertDetails(auth: Metadata['auth_type'], details: z.infer<typeof signInDetails>): void {
  if (auth === 'GUEST' || auth === 'HUMAN_ASSISTED') return;
  if (!details.password) throw badInput('Enter the password of this account.', 'password');
  const ok = auth === 'PHONE_PASSWORD' ? PHONE.test(details.identifier) : EMAIL.test(details.identifier);
  if (!ok) throw badInput(auth === 'PHONE_PASSWORD' ? 'Enter the phone number, digits only.' : 'Enter the email address of this account.', 'identifier');
}

/** The account must be for an application that exists there and signs in that way; a shared one, for at least one. */
async function assertApplication(input: Metadata): Promise<void> {
  const { application_key, environment } = input;
  const where = application_key === ALL_APPLICATIONS ? { environment } : { key: application_key, environment };
  const applications = await SimulatorApplicationModel.find(where).select('auth_types').lean();
  if (applications.length === 0) throw badInput('Pick an application registered in this environment.', 'application_key');
  if (!applications.some(({ auth_types }) => auth_types.includes(input.auth_type))) throw badInput('This application does not sign in that way.', 'auth_type');
}

const log = (type: string, doc: ISimulatorAccount, actor: SimulatorActor, data: Record<string, unknown> = {}) =>
  recordSimulatorEvent({
    category: 'CREDENTIAL_USAGE',
    type,
    result: 'OK',
    actor,
    operation: type,
    account_id: String(doc._id),
    application_key: doc.application_key,
    environment: doc.environment,
    data,
  });

async function load(id: string): Promise<ISimulatorAccount> {
  const doc = await SimulatorAccountModel.findById(idOrNotFound(id, 'account'));
  if (!doc) throw notFound('account');
  return doc;
}

const sealed = (id: string, details: z.infer<typeof signInDetails>) => ({
  'secret.identifier': sealVaultValue(details.identifier, id, 'identifier'),
  'secret.password': sealVaultValue(details.password, id, 'password'),
});

const dates = (input: Metadata) => ({ expires_at: input.expires_at ? new Date(input.expires_at) : null });

async function write(work: () => Promise<ISimulatorAccount | null>): Promise<ISimulatorAccount> {
  try {
    const doc = await work();
    if (!doc) throw notFound('account');
    return doc;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw conflict('An account with that label already exists in this environment.');
    throw error;
  }
}

export const simulatorAccountService = {
  async table(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorAccount>(SimulatorAccountModel, visibleTo(actor), query, ACCOUNT_TABLE);
    return { rows: await Promise.all(docs.map(toAccountPub)), total, page, page_size };
  },

  /** The accounts this actor could sign in with, for one application in one environment. */
  async eligible(applicationKey: string, environment: string, actor: SimulatorActor): Promise<AccountPub[]> {
    const docs = await SimulatorAccountModel.find({
      ...visibleTo(actor),
      status: 'ACTIVE',
      $and: [{ $or: [{ expires_at: null }, { expires_at: { $gt: new Date() } }] }, await accountsFor({ application_key: applicationKey, environment })],
    }).sort({ label: 1 });
    return Promise.all(docs.map(toAccountPub));
  },

  async get(id: string, actor: SimulatorActor): Promise<AccountPub> {
    const doc = await load(id);
    const visible = isAssigned(doc, actor) && (actor.kind === 'HUMAN' || doc.ai_allowed);
    if (!visible) throw notFound('account');
    return toAccountPub(doc);
  },

  async create(raw: unknown, actor: SimulatorActor): Promise<AccountPub> {
    const { identifier, password, ...input } = await validate(createInput, raw);
    await assertApplication(input);
    assertDetails(input.auth_type, { identifier, password });
    const _id = new Types.ObjectId();
    const secrets = sealed(String(_id), { identifier, password });
    const doc = await write(() =>
      SimulatorAccountModel.create({
        ...input,
        role_label: input.role_label ?? '',
        expected_roles: input.expected_roles ?? [],
        ...dates(input),
        _id,
        identifier_hint: hintOf(identifier),
        secret: { identifier: secrets['secret.identifier'], password: secrets['secret.password'] },
        owner_id: actor.id,
        rotated_at: new Date(),
        updated_by_id: actor.id,
      })
    );
    await log('CREATED', doc, actor);
    return toAccountPub(doc);
  },

  /** Everything but how it signs in: that is `rotate`, and where it belongs is fixed. */
  async update(id: string, raw: unknown, actor: SimulatorActor): Promise<AccountPub> {
    const current = await load(id);
    const input = await validate(metadata, raw);
    const moved = input.application_key !== current.application_key || input.environment !== current.environment || input.auth_type !== current.auth_type;
    if (moved) throw badInput('An account keeps its application, environment and sign-in method. Create another one instead.', 'application_key');
    // A form that does not show the country code must not wipe it.
    const phone_extension = input.phone_extension || current.phone_extension;
    // Nor may a form without the old role fields wipe what an older one saved.
    const role_label = input.role_label ?? current.role_label;
    const expected_roles = input.expected_roles ?? current.expected_roles;
    const doc = await write(() =>
      SimulatorAccountModel.findByIdAndUpdate(
        current._id,
        { $set: { ...input, ...dates(input), phone_extension, role_label, expected_roles, updated_by_id: actor.id } },
        { new: true }
      )
    );
    await log('UPDATED', doc, actor);
    return toAccountPub(doc);
  },

  async setAccess(id: string, raw: unknown, actor: SimulatorActor): Promise<AccountPub> {
    const input = await validate(accessInput, raw);
    const _id = idOrNotFound(id, 'account');
    const doc = await write(() => SimulatorAccountModel.findByIdAndUpdate(_id, { $set: { ...input, updated_by_id: actor.id } }, { new: true }));
    await log('ACCESS_CHANGED', doc, actor, { people: input.authorized_user_ids.length, roles: input.authorized_roles.join(' ') });
    return toAccountPub(doc);
  },

  async rotate(id: string, raw: unknown, actor: SimulatorActor): Promise<AccountPub> {
    const current = await load(id);
    if (current.status === 'REVOKED') throw conflict('This account is revoked: it can no longer be signed in with.');
    const details = await validate(signInDetails, raw);
    assertDetails(current.auth_type, details);
    const doc = await write(() =>
      SimulatorAccountModel.findByIdAndUpdate(
        current._id,
        { $set: { ...sealed(id, details), identifier_hint: hintOf(details.identifier), rotated_at: new Date(), failures_in_a_row: 0, updated_by_id: actor.id } },
        { new: true }
      )
    );
    await log('ROTATED', doc, actor);
    return toAccountPub(doc);
  },

  /** Ends the account's use. Its sign-in details are removed, not kept beside the word "revoked". */
  async revoke(id: string, raw: unknown, actor: SimulatorActor): Promise<AccountPub> {
    const { reason } = await validate(revokeInput, raw);
    const current = await load(id);
    if (current.status === 'REVOKED') throw conflict('This account is already revoked.');
    const doc = await write(() =>
      SimulatorAccountModel.findByIdAndUpdate(
        current._id,
        {
          $set: {
            status: 'REVOKED',
            revoked_at: new Date(),
            revoked_by_id: actor.id,
            revoke_reason: reason,
            'secret.identifier': '',
            'secret.password': '',
            updated_by_id: actor.id,
          },
        },
        { new: true }
      )
    );
    await log('REVOKED', doc, actor);
    return toAccountPub(doc);
  },

  /** How the vault is keyed, and how many accounts still wait to be re-sealed. */
  async keyStatus() {
    const rows = await SimulatorAccountModel.find({ status: 'ACTIVE' }).select('+secret.identifier +secret.password').lean();
    const key_id = currentVaultKeyId();
    const stale = rows.filter((row) => [row.secret.identifier, row.secret.password].some((value) => value !== '' && vaultKeyIdOf(value) !== key_id));
    return { key_id, dedicated: hasDedicatedVaultKey(), accounts: rows.length, waiting: stale.length };
  },

  /** Re-seals every account with the newest key, so the old one can be taken out of the ring. */
  async reseal(actor: SimulatorActor) {
    const rows = await SimulatorAccountModel.find().select('+secret.identifier +secret.password');
    await inSequence(rows, async (row) => {
      const id = String(row._id);
      const details = { identifier: openVaultValue(row.secret.identifier, id, 'identifier'), password: openVaultValue(row.secret.password, id, 'password') };
      // Only over what was read: an account rotated or revoked meanwhile keeps that, not its old details.
      const unchanged = { _id: row._id, 'secret.identifier': row.secret.identifier, 'secret.password': row.secret.password };
      await SimulatorAccountModel.updateOne(unchanged, { $set: sealed(id, details) });
    });
    await recordSimulatorEvent({ category: 'CREDENTIAL_USAGE', type: 'VAULT_RESEALED', result: 'OK', actor, operation: 'resealSimulatorVault', data: { accounts: rows.length } });
    return simulatorAccountService.keyStatus();
  },
};
