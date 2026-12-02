jest.mock('../../sessions/simulatorSession.service', () => ({
  simulatorSessionService: { launch: jest.fn(), close: jest.fn(), closeForAccount: jest.fn() },
}));

import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import type { SimulatorActor } from '../../access/simulatorAccess.service';
import { SimulatorEventModel } from '../../events/simulatorEvent.model';
import { SimulatorApplicationModel } from '../../registry/simulatorApplication.model';
import { SimulatorDeviceModel } from '../../registry/simulatorDevice.model';
import { simulatorSessionService } from '../../sessions/simulatorSession.service';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { noteSignIn, openAccountForSignIn, usableAccount } from '../../vault/simulatorAccount.access';
import { credentialEntryOf } from '../../vault/simulatorAccount.entry';
import { SimulatorAccountModel, type AccountOperation } from '../../vault/simulatorAccount.model';
import { simulatorAccountService } from '../../vault/simulatorAccount.service';
import { conflict } from '../../simulator.errors';
import { testAccountSignIn } from '../../vault/simulatorAccount.test-login';
import { currentVaultKeyId, openVaultValue } from '../../vault/simulatorVault.crypto';
import { actor, deviceInput, eventsOf, holding, newId, person, refusal, stagingApplication, wholeHistory } from '../support/coreFixtures';

const IDENTIFIER = 'demo.host.secret@duncit.com';
const PASSWORD = 'C0rrect-Horse-Battery!';
const NEW_PASSWORD = 'Rot4ted-Staple-Horse!';
const DAY_MS = 24 * 60 * 60 * 1000;

const keysBefore = process.env.SIMULATOR_VAULT_KEYS;
const setKeys = (value?: string) => {
  if (value === undefined) delete process.env.SIMULATOR_VAULT_KEYS;
  else process.env.SIMULATOR_VAULT_KEYS = value;
};
const newKey = () => randomBytes(32).toString('base64');

beforeAll(async () => {
  await Promise.all([SimulatorAccountModel.init(), SimulatorEventModel.init()]);
}, 60_000);
beforeEach(async () => {
  setKeys(undefined);
  await SimulatorApplicationModel.create(stagingApplication());
});
afterEach(() => {
  clearSimulatorSettings();
  jest.restoreAllMocks();
});
afterAll(() => setKeys(keysBefore));

const metadata = (over: Record<string, unknown> = {}) => ({
  label: 'Demo host',
  application_key: 'partners',
  environment: 'STAGING',
  role_label: 'Host',
  expected_roles: ['HOST'],
  auth_type: 'EMAIL_PASSWORD',
  allowed_operations: ['MANUAL', 'AUTOMATION', 'RECORDING'],
  ...over,
});
const input = (over: Record<string, unknown> = {}) => ({ ...metadata(), identifier: IDENTIFIER, password: PASSWORD, ...over });
const admin = actor();
const create = (over: Record<string, unknown> = {}, who: SimulatorActor = admin) => simulatorAccountService.create(input(over), who);
const secretOf = async (id: string) => {
  const doc = await SimulatorAccountModel.findById(id).select('+secret.identifier +secret.password').lean().orFail();
  return doc.secret;
};
const USE = { application_key: 'partners', environment: 'STAGING', operation: 'MANUAL' as AccountOperation };
const SESSION = { id: newId(), correlation_id: 'corr-1', application_key: 'partners' };
const user = (over: Partial<SimulatorActor> = {}) => holding(['simulator.credentials.use', 'simulator.credentials.view_metadata'], over);
const assign = (id: string, over: Record<string, unknown>) =>
  simulatorAccountService.setAccess(id, { owner_id: admin.id, authorized_user_ids: [], authorized_roles: [], ...over }, admin);

describe('an account at rest', () => {
  it('holds its sign-in details sealed, and only when they are asked for', async () => {
    const { id } = await create();
    const row = JSON.stringify(await SimulatorAccountModel.collection.findOne({ _id: new Types.ObjectId(id) }));
    expect(row).not.toContain(IDENTIFIER);
    expect(row).not.toContain(PASSWORD);
    const { identifier, password } = await secretOf(id);
    expect(identifier.startsWith(`sv1:${currentVaultKeyId()}:`)).toBe(true);
    expect(openVaultValue(password, id, 'password')).toBe(PASSWORD);
    expect((await SimulatorAccountModel.findById(id).lean())?.secret ?? {}).toEqual({});
  });

  it('cannot be signed in with another account’s sealed details', async () => {
    const victim = await create();
    const thief = await create({ label: 'Thief', identifier: 'thief@duncit.com', password: 'thief-password' });
    const { identifier, password } = await secretOf(victim.id);
    await SimulatorAccountModel.collection.updateOne({ _id: new Types.ObjectId(thief.id) }, { $set: { secret: { identifier, password } } });
    const doc = await usableAccount(thief.id, admin, USE);
    await expect(openAccountForSignIn(doc, admin, SESSION)).rejects.toThrow('could not be opened');
  });

  it('cannot have its identifier read as its password', async () => {
    const { id } = await create();
    const { identifier } = await secretOf(id);
    await SimulatorAccountModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { 'secret.password': identifier } });
    await expect(openAccountForSignIn(await usableAccount(id, admin, USE), admin, SESSION)).rejects.toThrow('could not be opened');
  });
});

describe('what anybody is told', () => {
  it('never holds the identifier or the password: not an answer, a row, an event or an error', async () => {
    const said: unknown[] = [];
    const tell = async (work: Promise<unknown>) => {
      said.push(await work.catch((error: Error) => ({ refused: error.message, ...error })));
    };
    const account = await create({ notes: 'for demos', ai_allowed: true });
    await tell(Promise.resolve(account));
    await tell(simulatorAccountService.get(account.id, admin));
    await tell(simulatorAccountService.table({ search: 'demo' }, admin));
    await tell(simulatorAccountService.table({ search: PASSWORD, sort_by: 'secret.password', filters: [{ field: 'secret.password', op: 'contains', value: 'sv1' }] }, admin));
    await tell(simulatorAccountService.eligible('partners', 'STAGING', admin));
    await tell(simulatorAccountService.update(account.id, metadata({ label: 'Renamed' }), admin));
    await tell(create({ label: 'Renamed' }));
    await tell(create({ auth_type: 'PHONE_PASSWORD', label: 'Phone' }));
    await tell(create({ password: PASSWORD + 'x'.repeat(200), label: 'Long' }));
    await tell(simulatorAccountService.rotate(account.id, { identifier: IDENTIFIER, password: NEW_PASSWORD }, admin));
    await tell(simulatorAccountService.rotate(account.id, { identifier: 'not an email', password: NEW_PASSWORD }, admin));
    await tell(simulatorAccountService.keyStatus());
    await tell(simulatorAccountService.reseal(admin));
    await openAccountForSignIn(await usableAccount(account.id, admin, USE), admin, SESSION);
    await noteSignIn(account.id, false, 'WRONG_PASSWORD');
    await tell(simulatorAccountService.revoke(account.id, { reason: 'No longer used' }, admin));
    await tell(usableAccount(account.id, admin, USE));

    expect(said.length).toBe(15);
    const everything = `${JSON.stringify(said)}${await wholeHistory()}`;
    for (const secret of [IDENTIFIER, PASSWORD, NEW_PASSWORD, 'demo.host.secret']) expect(everything).not.toContain(secret);
    expect(everything).not.toMatch(/sv1:/);
  });

  it('is a hint, and where the account stands', async () => {
    const owner = await person('Asha');
    const saved = await create({ expires_at: new Date(Date.now() + DAY_MS).toISOString(), rotate_every_days: 30, phone_extension: '91' }, actor({ id: owner }));
    expect(saved).toMatchObject({
      identifier_hint: 'd•••@duncit.com',
      owner_id: owner,
      owner_name: 'Asha',
      status: 'ACTIVE',
      expired: false,
      rotation_status: 'FRESH',
      ai_allowed: false,
      expected_roles: ['HOST'],
      last_used_at: null,
      failures_in_a_row: 0,
      revoked_at: null,
    });
    expect(Object.keys(saved)).not.toEqual(expect.arrayContaining(['secret']));
  });
});

describe('creating an account', () => {
  it('is on record, without what was put in it', async () => {
    const { id } = await create();
    expect(await eventsOf()).toMatchObject([{ category: 'CREDENTIAL_USAGE', type: 'CREATED', actor_id: admin.id, account_id: id, application_key: 'partners', environment: 'STAGING', data: {} }]);
  });

  it.each([
    ['a label somebody took', { label: 'Demo host' }, 'CONFLICT', {}],
    ['an application nobody registered there', { environment: 'PRODUCTION' }, 'BAD_USER_INPUT', { field: 'application_key' }],
    ['a sign-in the application does not have', { application_key: 'guests', auth_type: 'EMAIL_PASSWORD' }, 'BAD_USER_INPUT', { field: 'auth_type' }],
    ['a label that is too short', { label: 'B' }, 'BAD_USER_INPUT', {}],
    ['a missing password', { label: 'Second', password: '' }, 'BAD_USER_INPUT', { field: 'password' }],
    ['an email that is none', { label: 'Second', identifier: 'demo' }, 'BAD_USER_INPUT', { field: 'identifier' }],
    ['a phone with letters', { label: 'Second', auth_type: 'PHONE_PASSWORD', identifier: '98765abc10' }, 'BAD_USER_INPUT', { field: 'identifier' }],
    ['a role that does not exist', { label: 'Second', expected_roles: ['KING'] }, 'BAD_USER_INPUT', {}],
    ['no operation', { label: 'Second', allowed_operations: [] }, 'BAD_USER_INPUT', {}],
    ['an expiry that is no date', { label: 'Second', expires_at: 'soon' }, 'BAD_USER_INPUT', {}],
  ])('is refused with %s', async (_what, over, code, extra) => {
    await SimulatorApplicationModel.create(stagingApplication({ key: 'guests', auth_types: ['GUEST'] }));
    await create();
    await expect(create(over)).rejects.toEqual(refusal(code, extra));
    expect(await SimulatorAccountModel.countDocuments()).toBe(1);
  });

  it('takes a phone number, or nothing for one a person signs in', async () => {
    await expect(create({ label: 'Phone', auth_type: 'PHONE_PASSWORD', identifier: '9876543210' })).resolves.toMatchObject({ identifier_hint: '•••10' });
    const guest = await create({ label: 'Guest', auth_type: 'GUEST', identifier: '', password: '' });
    expect(guest.identifier_hint).toBe('');
    expect(await secretOf(guest.id)).toEqual({ identifier: '', password: '' });
    await expect(create({ label: 'Assisted', auth_type: 'HUMAN_ASSISTED', identifier: '', password: '' })).resolves.toMatchObject({ auth_type: 'HUMAN_ASSISTED' });
  });

  it.each(['1234567', '12345678', ' p@ss w0rd!<>$ ', 'x'])('keeps the password %j exactly as typed: the vault has no password policy', async (password) => {
    const { id } = await create({ password });
    expect(openVaultValue((await secretOf(id)).password, id, 'password')).toBe(password);
  });

  it('needs no role: what the application reports after sign-in is the role', async () => {
    const { role_label: _label, expected_roles: _roles, ...noRole } = input();
    const saved = await simulatorAccountService.create(noRole, admin);
    expect(saved).toMatchObject({ role_label: '', expected_roles: [] });
  });

  it('passes on a failure that is not about the label', async () => {
    jest.spyOn(SimulatorAccountModel, 'create').mockRejectedValue(new Error('down') as never);
    await expect(create()).rejects.toThrow('down');
  });
});

describe('changing an account', () => {
  it('changes what describes it, and leaves what signs it in', async () => {
    const { id } = await create({ expires_at: new Date(Date.now() + DAY_MS).toISOString() });
    const before = await secretOf(id);
    await expect(simulatorAccountService.update(id, metadata({ label: 'Renamed', ai_allowed: true, password: 'sneaky' }), admin)).resolves.toMatchObject({ label: 'Renamed', ai_allowed: true, expires_at: null });
    expect(await secretOf(id)).toEqual(before);
    expect(await eventsOf({ type: 'UPDATED' })).toMatchObject([{ account_id: id, actor_id: admin.id }]);
  });

  it('keeps the role an older form saved when a newer one leaves it out', async () => {
    const { id } = await create();
    const { role_label: _label, expected_roles: _roles, ...noRole } = metadata({ label: 'Renamed' });
    await expect(simulatorAccountService.update(id, noRole, admin)).resolves.toMatchObject({ label: 'Renamed', role_label: 'Host', expected_roles: ['HOST'] });
  });

  it.each([
    ['application', { application_key: 'admin' }],
    ['environment', { environment: 'PRODUCTION' }],
    ['sign-in', { auth_type: 'PHONE_PASSWORD' }],
  ])('never moves it to another %s', async (_what, over) => {
    const { id } = await create();
    await expect(simulatorAccountService.update(id, metadata(over), admin)).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'application_key' }));
  });

  it('refuses what is not there', async () => {
    for (const id of [newId(), 'nope']) {
      await expect(simulatorAccountService.update(id, metadata(), admin)).rejects.toEqual(refusal('NOT_FOUND'));
      await expect(simulatorAccountService.rotate(id, { identifier: IDENTIFIER, password: PASSWORD }, admin)).rejects.toEqual(refusal('NOT_FOUND'));
      await expect(simulatorAccountService.revoke(id, { reason: 'gone already' }, admin)).rejects.toEqual(refusal('NOT_FOUND'));
      await expect(assign(id, {})).rejects.toEqual(refusal('NOT_FOUND'));
      await expect(simulatorAccountService.get(id, admin)).rejects.toEqual(refusal('NOT_FOUND'));
    }
  });

  it('rotates what signs it in, and starts its schedule and failures over', async () => {
    const { id } = await create({ rotate_every_days: 30 });
    await SimulatorAccountModel.updateOne({ _id: id }, { $set: { rotated_at: new Date(Date.now() - 60 * DAY_MS), failures_in_a_row: 4 } });
    expect((await simulatorAccountService.get(id, admin)).rotation_status).toBe('OVERDUE');
    const rotated = await simulatorAccountService.rotate(id, { identifier: 'other@duncit.com', password: NEW_PASSWORD }, admin);
    expect(rotated).toMatchObject({ rotation_status: 'FRESH', failures_in_a_row: 0, identifier_hint: 'o•••@duncit.com' });
    expect(openVaultValue((await secretOf(id)).password, id, 'password')).toBe(NEW_PASSWORD);
    await expect(simulatorAccountService.rotate(id, { identifier: IDENTIFIER }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'password' }));
  });

  it('wipes what signs it in when it is revoked, for good', async () => {
    const { id } = await create();
    const revoked = await simulatorAccountService.revoke(id, { reason: 'Left the team' }, admin);
    expect(revoked).toMatchObject({ status: 'REVOKED', revoke_reason: 'Left the team' });
    expect(revoked.revoked_at).not.toBeNull();
    expect(await secretOf(id)).toEqual({ identifier: '', password: '' });
    await expect(simulatorAccountService.revoke(id, { reason: 'again please' }, admin)).rejects.toEqual(refusal('CONFLICT'));
    await expect(simulatorAccountService.rotate(id, { identifier: IDENTIFIER, password: PASSWORD }, admin)).rejects.toEqual(refusal('CONFLICT'));
    expect(await secretOf(id)).toEqual({ identifier: '', password: '' });
    await expect(simulatorAccountService.revoke((await create({ label: 'Other' })).id, { reason: 'no' }, admin)).rejects.toEqual(refusal('BAD_USER_INPUT'));
  });
});

describe('who sees an account', () => {
  const labels = async (who: SimulatorActor) => (await simulatorAccountService.table(null, who)).rows.map((row) => row.label);
  const eligible = async (who: SimulatorActor) => (await simulatorAccountService.eligible('partners', 'STAGING', who)).map((row) => row.label);

  it('is who runs the vault, its owner, and who it was given to', async () => {
    const mine = user();
    const byRole = user({ roles: ['MARKETING_MANAGER'] });
    const owner = user();
    const stranger = user({ roles: ['SUPPORT_USER'] });
    const { id } = await create();
    await assign(id, { owner_id: owner.id, authorized_user_ids: [mine.id], authorized_roles: ['MARKETING_MANAGER'] });
    for (const who of [admin, mine, byRole, owner]) {
      expect(await labels(who)).toEqual(['Demo host']);
      expect(await eligible(who)).toEqual(['Demo host']);
      await expect(simulatorAccountService.get(id, who)).resolves.toMatchObject({ id });
    }
    expect(await labels(stranger)).toEqual([]);
    expect(await eligible(stranger)).toEqual([]);
    await expect(simulatorAccountService.get(id, stranger)).rejects.toEqual(refusal('NOT_FOUND'));
    expect(await eventsOf({ type: 'ACCESS_CHANGED' })).toMatchObject([{ account_id: id, data: { people: 1, roles: 'MARKETING_MANAGER' } }]);
  });

  it('is an AI only when its person does and the account allows AI', async () => {
    const person1 = user({ kind: 'AI' });
    const closed = await create();
    const open = await create({ label: 'For AI', ai_allowed: true });
    await assign(closed.id, { authorized_user_ids: [person1.id] });
    await assign(open.id, { authorized_user_ids: [person1.id] });
    expect(await labels(person1)).toEqual(['For AI']);
    expect(await eligible(person1)).toEqual(['For AI']);
    await expect(simulatorAccountService.get(closed.id, person1)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(simulatorAccountService.get(open.id, person1)).resolves.toMatchObject({ label: 'For AI' });
  });

  it('offers only what could sign in now: active, not expired, for this application', async () => {
    await create({ label: 'Good', expires_at: new Date(Date.now() + DAY_MS).toISOString() });
    await create({ label: 'Expired', expires_at: new Date(Date.now() - DAY_MS).toISOString() });
    const gone = await create({ label: 'Revoked' });
    await simulatorAccountService.revoke(gone.id, { reason: 'Left the team' }, admin);
    expect(await eligible(admin)).toEqual(['Good']);
    expect(await simulatorAccountService.eligible('admin', 'STAGING', admin)).toEqual([]);
    expect((await simulatorAccountService.table(null, admin)).rows.find((row) => row.label === 'Expired')).toMatchObject({ expired: true });
  });

  it('refuses to be given to what is no person or role', async () => {
    const { id } = await create();
    await expect(assign(id, { authorized_user_ids: ['me'] })).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(assign(id, { authorized_roles: ['KING'] })).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await expect(assign(id, { owner_id: '' })).rejects.toEqual(refusal('BAD_USER_INPUT'));
  });
});

describe('using an account', () => {
  const given = async (who: SimulatorActor, over: Record<string, unknown> = {}) => {
    const { id } = await create(over);
    await assign(id, { authorized_user_ids: [who.id] });
    return id;
  };
  const refusalsOf = async () => (await eventsOf({ type: 'USE_REFUSED' })).map((event) => [event.error_code, event.result, event.category]);

  it('is for who it was given to', async () => {
    const who = user();
    const id = await given(who);
    await expect(usableAccount(id, who, USE)).resolves.toMatchObject({ label: 'Demo host' });
    expect(await refusalsOf()).toEqual([]);
  });

  it('is as if it did not exist for anybody else, and that is on record', async () => {
    const id = await given(user());
    const stranger = user({ roles: ['SUPPORT_USER'] });
    await expect(usableAccount(id, stranger, USE)).rejects.toEqual(refusal('NOT_FOUND'));
    expect(await eventsOf({ type: 'USE_REFUSED' })).toMatchObject([{ error_code: 'NOT_ASSIGNED', result: 'DENIED', account_id: id, actor_id: stranger.id }]);
  });

  it('needs the permission, not only the assignment', async () => {
    const who = holding(['simulator.credentials.view_metadata']);
    const id = await given(who);
    await expect(usableAccount(id, who, USE)).rejects.toEqual(refusal('NOT_FOUND'));
    expect(await refusalsOf()).toEqual([['NOT_ASSIGNED', 'DENIED', 'CREDENTIAL_USAGE']]);
  });

  it('is refused where nothing is there to use', async () => {
    await expect(usableAccount(newId(), admin, USE)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(usableAccount('nope', admin, USE)).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('is refused once it is revoked or expired', async () => {
    const who = user();
    const revoked = await given(who);
    await simulatorAccountService.revoke(revoked, { reason: 'Left the team' }, admin);
    const expired = await given(who, { label: 'Old', expires_at: new Date(Date.now() - 1000).toISOString() });
    await expect(usableAccount(revoked, who, USE)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'ACCOUNT_REVOKED' }));
    await expect(usableAccount(expired, who, USE)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'ACCOUNT_EXPIRED' }));
    expect(await refusalsOf()).toEqual([['ACCOUNT_REVOKED', 'DENIED', 'CREDENTIAL_USAGE'], ['ACCOUNT_EXPIRED', 'DENIED', 'CREDENTIAL_USAGE']]);
  });

  it('is refused to an AI the account is closed to', async () => {
    const who = user({ kind: 'AI' });
    const id = await given(who);
    await expect(usableAccount(id, who, USE)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'AI_NOT_ALLOWED' }));
    await expect(usableAccount(await given(who, { label: 'For AI', ai_allowed: true }), who, USE)).resolves.toMatchObject({ label: 'For AI' });
    expect(await eventsOf({ type: 'USE_REFUSED' })).toMatchObject([{ error_code: 'AI_NOT_ALLOWED', actor_kind: 'AI' }]);
  });

  it('is refused for what the account is not for', async () => {
    const who = user();
    const id = await given(who, { allowed_operations: ['MANUAL'] });
    await expect(usableAccount(id, who, { ...USE, operation: 'AUTOMATION' })).rejects.toEqual(refusal('FORBIDDEN', { reason: 'OPERATION_NOT_ALLOWED' }));
    expect(await refusalsOf()).toEqual([['OPERATION_NOT_ALLOWED', 'DENIED', 'CREDENTIAL_USAGE']]);
  });

  it('is for every operation unless its record says which', async () => {
    const { allowed_operations: _all, ...rest } = metadata();
    const doc = await SimulatorAccountModel.create({ ...rest, owner_id: admin.id, rotated_at: new Date() });
    for (const operation of ['MANUAL', 'AUTOMATION', 'RECORDING'] as const) {
      await expect(usableAccount(String(doc._id), admin, { ...USE, operation })).resolves.toMatchObject({ label: 'Demo host', ai_allowed: false });
    }
  });

  it('is refused in another application or environment', async () => {
    const who = user();
    const id = await given(who);
    await expect(usableAccount(id, who, { ...USE, application_key: 'admin' })).rejects.toEqual(refusal('CONFLICT', { reason: 'ACCOUNT_MISMATCH' }));
    await expect(usableAccount(id, who, { ...USE, environment: 'PRODUCTION' })).rejects.toEqual(refusal('CONFLICT', { reason: 'ACCOUNT_MISMATCH' }));
    expect(await refusalsOf()).toEqual([['ACCOUNT_MISMATCH', 'DENIED', 'CREDENTIAL_USAGE'], ['ACCOUNT_MISMATCH', 'DENIED', 'CREDENTIAL_USAGE']]);
  });
});

describe('an account every application shares', () => {
  const ALL = { label: 'Everywhere', application_key: 'ALL' };
  const crm = (over: Record<string, unknown> = {}) => SimulatorApplicationModel.create(stagingApplication({ key: 'crm', name: 'CRM', auth_types: ['EMAIL_PASSWORD'], ...over }));

  it('is made for an environment that has an application which signs in that way', async () => {
    await expect(create(ALL)).resolves.toMatchObject({ application_key: 'ALL', environment: 'STAGING' });
    await expect(create({ ...ALL, environment: 'PRODUCTION' })).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'application_key' }));
    await SimulatorApplicationModel.updateMany({}, { $set: { auth_types: ['GUEST'] } });
    await expect(create({ ...ALL, label: 'No way in' })).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'auth_type' }));
  });

  it('is offered, and may be used, in each application beside that application’s own', async () => {
    await crm();
    const { id } = await create(ALL);
    await create();
    const offered = async (key: string, environment = 'STAGING') => (await simulatorAccountService.eligible(key, environment, admin)).map((row) => row.label);
    expect(await offered('partners')).toEqual(['Demo host', 'Everywhere']);
    expect(await offered('crm')).toEqual(['Everywhere']);
    await expect(usableAccount(id, admin, { ...USE, application_key: 'crm' })).resolves.toMatchObject({ label: 'Everywhere' });
  });

  it('is neither offered nor usable in another environment, an unknown application, or one that signs in another way', async () => {
    await crm({ auth_types: ['PHONE_PASSWORD'] });
    await crm({ key: 'partners', environment: 'PRODUCTION' });
    const { id } = await create(ALL);
    for (const place of [{ environment: 'PRODUCTION' }, { application_key: 'nowhere' }, { application_key: 'crm' }]) {
      const use = { ...USE, ...place };
      expect(await simulatorAccountService.eligible(use.application_key, use.environment, admin)).toEqual([]);
      await expect(usableAccount(id, admin, use)).rejects.toEqual(refusal('CONFLICT', { reason: 'ACCOUNT_MISMATCH' }));
    }
  });

  it('is still only for the people it was given to', async () => {
    const stranger = user({ roles: ['SUPPORT_USER'] });
    const { id } = await create(ALL);
    expect(await simulatorAccountService.eligible('partners', 'STAGING', stranger)).toEqual([]);
    await expect(usableAccount(id, stranger, USE)).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('stays shared: it cannot be moved to one application', async () => {
    const { id } = await create(ALL);
    await expect(simulatorAccountService.update(id, metadata({ label: 'Everywhere' }), admin)).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'application_key' }));
  });

  it('is on record under the application it was typed into', async () => {
    await crm();
    const { id } = await create(ALL);
    await openAccountForSignIn(await usableAccount(id, admin, { ...USE, application_key: 'crm' }), admin, { ...SESSION, application_key: 'crm' });
    expect(await eventsOf({ type: 'USED_FOR_SIGN_IN' })).toMatchObject([{ account_id: id, application_key: 'crm', environment: 'STAGING' }]);
  });

  it('is tested in the first application the person may open that signs in its way', async () => {
    const launch = jest.mocked(simulatorSessionService.launch);
    launch.mockReset();
    launch.mockResolvedValue({ id: 'session-1' } as never);
    await SimulatorDeviceModel.create(deviceInput());
    await crm({ key: 'off', name: 'A off', enabled: false });
    await crm({ key: 'phone', name: 'B phone', auth_types: ['PHONE_PASSWORD'] });
    const first = await crm({ name: 'C crm' });
    const { id } = await create(ALL);
    await testAccountSignIn(id, admin);
    expect(launch).toHaveBeenCalledWith(expect.objectContaining({ application_id: String(first._id), account_id: id }), admin);
    await SimulatorApplicationModel.updateMany({}, { $set: { enabled: false } });
    await expect(testAccountSignIn(id, admin)).rejects.toEqual(refusal('CONFLICT', { reason: 'NOT_READY' }));
  });
});

describe('opening the details for a sign-in', () => {
  it('gives them, and says who used which account in which session', async () => {
    const { id } = await create({ phone_extension: '91' });
    const opened = await openAccountForSignIn(await usableAccount(id, admin, USE), admin, SESSION);
    expect(opened).toEqual({ identifier: IDENTIFIER, phone_extension: '91', password: PASSWORD });
    expect(await eventsOf({ type: 'USED_FOR_SIGN_IN' })).toMatchObject([
      { category: 'CREDENTIAL_USAGE', result: 'OK', actor_id: admin.id, account_id: id, session_id: SESSION.id, correlation_id: 'corr-1', application_key: 'partners', environment: 'STAGING' },
    ]);
    expect((await simulatorAccountService.get(id, admin)).last_used_at).not.toBeNull();
  });

  it('writes the use down before anything is opened', async () => {
    const { id } = await create();
    await SimulatorAccountModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { 'secret.identifier': 'sv1:broken' } });
    await expect(openAccountForSignIn(await usableAccount(id, admin, USE), admin, SESSION)).rejects.toThrow('could not be opened');
    expect(await eventsOf({ type: 'USED_FOR_SIGN_IN' })).toHaveLength(1);
  });

  it('keeps them sealed when the use cannot be written down', async () => {
    const { id } = await create();
    const doc = await usableAccount(id, admin, USE);
    jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue(new Error('log is full') as never);
    const read = jest.spyOn(SimulatorAccountModel, 'findById');
    await expect(openAccountForSignIn(doc, admin, SESSION)).rejects.toThrow('log is full');
    expect(read).not.toHaveBeenCalled();
    read.mockRestore();
    expect((await SimulatorAccountModel.findById(id).lean())?.last_used_at).toBeNull();
  });

  it('is not possible for an account that went away meanwhile', async () => {
    const { id } = await create();
    const doc = await usableAccount(id, admin, USE);
    await SimulatorAccountModel.deleteOne({ _id: id });
    await expect(openAccountForSignIn(doc, admin, SESSION)).rejects.toEqual(refusal('NOT_FOUND'));
  });

  it('keeps how sign-ins went on the account', async () => {
    const { id } = await create();
    await noteSignIn(id, false, 'WRONG_PASSWORD');
    await noteSignIn(id, false, 'WRONG_PASSWORD');
    expect(await simulatorAccountService.get(id, admin)).toMatchObject({ failures_in_a_row: 2, last_failure_code: 'WRONG_PASSWORD', last_success_at: null });
    await noteSignIn(id, true, '');
    const after = await simulatorAccountService.get(id, admin);
    expect(after).toMatchObject({ failures_in_a_row: 0, last_failure_code: '' });
    expect(after.last_success_at).not.toBeNull();
  });
});

describe('the vault’s keys', () => {
  it('are rotated by putting a new one in front and sealing again', async () => {
    const older = newKey();
    setKeys(older);
    const { id } = await create();
    const gone = await create({ label: 'Gone' });
    await simulatorAccountService.revoke(gone.id, { reason: 'Left the team' }, admin);
    await create({ label: 'Guest', auth_type: 'GUEST', identifier: '', password: '' });
    expect(await simulatorAccountService.keyStatus()).toEqual({ key_id: currentVaultKeyId(), dedicated: true, accounts: 2, waiting: 0 });

    const newer = newKey();
    setKeys(`${newer},${older}`);
    expect(await simulatorAccountService.keyStatus()).toMatchObject({ accounts: 2, waiting: 1 });
    await expect(simulatorAccountService.reseal(admin)).resolves.toEqual({ key_id: currentVaultKeyId(), dedicated: true, accounts: 2, waiting: 0 });
    expect(await eventsOf({ type: 'VAULT_RESEALED' })).toMatchObject([{ actor_id: admin.id, data: { accounts: 3 } }]);

    setKeys(newer);
    const opened = await openAccountForSignIn(await usableAccount(id, admin, USE), admin, SESSION);
    expect(opened).toMatchObject({ identifier: IDENTIFIER, password: PASSWORD });
  });

  it('are the stack’s own derived one until the vault has any', async () => {
    await create();
    expect(await simulatorAccountService.keyStatus()).toMatchObject({ dedicated: false, accounts: 1, waiting: 0 });
  });

  it('that were taken out too early open nothing, and nothing is overwritten', async () => {
    setKeys(newKey());
    const { id } = await create();
    const before = await secretOf(id);
    setKeys(newKey());
    await expect(simulatorAccountService.reseal(admin)).rejects.toThrow('could not be opened');
    expect(await secretOf(id)).toEqual(before);
    expect(await eventsOf({ type: 'VAULT_RESEALED' })).toEqual([]);
  });

  it('never bring back what was revoked while they were sealing again', async () => {
    const { id } = await create();
    const update = SimulatorAccountModel.updateOne.bind(SimulatorAccountModel);
    const racing = jest.spyOn(SimulatorAccountModel, 'updateOne').mockImplementationOnce(((filter: Record<string, unknown>, change: Record<string, unknown>) =>
      simulatorAccountService.revoke(id, { reason: 'Revoked meanwhile' }, admin).then(() => update(filter, change))) as never);
    await simulatorAccountService.reseal(admin);
    expect(racing).toHaveBeenCalledTimes(1);
    expect(await secretOf(id)).toEqual({ identifier: '', password: '' });
  });
});

describe('the country code of an account', () => {
  it('stays when a change leaves it out or empty, and changes when one is sent', async () => {
    const { id } = await create({ phone_extension: '91' });
    const stored = async () => (await SimulatorAccountModel.findById(id).lean())?.phone_extension;
    await simulatorAccountService.update(id, metadata(), admin);
    expect(await stored()).toBe('91');
    await simulatorAccountService.update(id, metadata({ phone_extension: '' }), admin);
    expect(await stored()).toBe('91');
    await simulatorAccountService.update(id, metadata({ phone_extension: '+44' }), admin);
    expect(await stored()).toBe('+44');
  });
});

describe('trying an account', () => {
  const service = jest.mocked(simulatorSessionService);

  it('opens the application in a browser, signs in, and closes it', async () => {
    const application = await SimulatorApplicationModel.findOne().orFail();
    await SimulatorDeviceModel.create([
      deviceInput({ key: 'wide', width: 800 }),
      deviceInput({ key: 'mine', width: 300 }),
      { ...deviceInput({ key: 'system', width: 400 }), is_system: true },
      { ...deviceInput({ key: 'away', width: 250 }), is_system: true, archived: true },
      { ...deviceInput({ key: 'safari', width: 250, browser: 'WEBKIT' }), is_system: true },
    ]);
    const device = await SimulatorDeviceModel.findOne({ key: 'system' }).orFail();
    const { id } = await create();
    service.launch.mockImplementation(async () => {
      await noteSignIn(id, true, '');
      return { id: 'session-1' } as never;
    });
    const tried = await testAccountSignIn(id, admin);
    expect(service.launch).toHaveBeenCalledWith({ application_id: String(application._id), device_id: String(device._id), account_id: id, mode: 'MANUAL', confirm_production: true }, admin);
    expect(service.close).toHaveBeenCalledWith('session-1', admin);
    expect(tried.last_success_at).not.toBeNull();
  });

  it.each(['GUEST', 'HUMAN_ASSISTED'])('is not for one a person signs in (%s)', async (auth_type) => {
    const { id } = await create({ auth_type, identifier: '', password: '' });
    await expect(testAccountSignIn(id, admin)).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'auth_type' }));
    expect(service.launch).not.toHaveBeenCalled();
  });

  it('needs a device, and the application to still be there', async () => {
    const { id } = await create();
    await expect(testAccountSignIn(id, admin)).rejects.toEqual(refusal('CONFLICT', { reason: 'NOT_READY' }));
    await SimulatorDeviceModel.create(deviceInput());
    await SimulatorApplicationModel.deleteMany({});
    await expect(testAccountSignIn(id, admin)).rejects.toEqual(refusal('CONFLICT', { reason: 'NOT_READY' }));
    expect(service.launch).not.toHaveBeenCalled();
  });

  it('answers though the browser had closed by itself, and says when it could not be closed', async () => {
    await SimulatorDeviceModel.create(deviceInput());
    const { id } = await create();
    service.launch.mockResolvedValue({ id: 'session-1' } as never);
    service.close.mockRejectedValueOnce(conflict('This session has ended.', 'SESSION_ENDED'));
    await expect(testAccountSignIn(id, admin)).resolves.toMatchObject({ id });
    service.close.mockRejectedValueOnce(new Error('no database'));
    await expect(testAccountSignIn(id, admin)).rejects.toThrow('no database');
  });

  it('is for who may see the account', async () => {
    const { id } = await create();
    await expect(testAccountSignIn(id, user({ roles: ['SUPPORT_USER'] }))).rejects.toEqual(refusal('NOT_FOUND'));
  });
});

describe('an account that is not saved yet', () => {
  it('is saved by a person through a Tech portal link that already names its application', async () => {
    const entry = await credentialEntryOf(' Partners ', 'STAGING');
    expect(entry).toMatchObject({ application_key: 'partners', environment: 'STAGING' });
    const url = new URL(entry.url);
    expect(url.pathname).toBe('/app-web-simulator/vault');
    expect(Object.fromEntries(url.searchParams)).toEqual({ add: '1', application: 'partners', environment: 'STAGING' });
    expect(entry.steps.join(' ')).toContain('never sees the password');
  });

  it('can be shared by every application of an environment', async () => {
    await expect(credentialEntryOf('all', 'STAGING')).resolves.toMatchObject({ application_key: 'ALL' });
  });

  it.each([
    ['an application nobody registered', 'nope', 'STAGING'],
    ['an environment it is not registered in', 'partners', 'PRODUCTION'],
    ['every application of an empty environment', 'ALL', 'PRODUCTION'],
  ] as const)('is refused for %s', async (_what, key, environment) => {
    await expect(credentialEntryOf(key, environment)).rejects.toEqual(refusal('BAD_USER_INPUT', { field: 'application_key' }));
  });
});
