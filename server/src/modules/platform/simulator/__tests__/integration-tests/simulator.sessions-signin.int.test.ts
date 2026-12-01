import mongoose from 'mongoose';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { simulatorSessionService } from '../../sessions/simulatorSession.service';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { SimulatorAccountModel } from '../../vault/simulatorAccount.model';
import { workerJson } from '../../worker/simulatorWorker.client';
import { IDENTIFIER, SIGN_IN_VALUE, account, actor, application, asAi, calls, device, events, info, refusal, session, workerAnswers } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
}));

const worker = workerJson as jest.Mock;
const person = actor();

const login = (over: Record<string, unknown> = {}) => ({ status: 'AUTHENTICATED', code: '', identity: { user_id: 'u-9', roles: ['HOST', 'USER'] }, ...over });

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
});

async function ready(accountOver: Parameters<typeof account>[2] = {}, sessionOver: Parameters<typeof session>[1] = {}) {
  const app = await application();
  const vault = await account(app, person, accountOver);
  const doc = await session(person, { application_id: String(app._id), application_key: app.key, ...sessionOver });
  return { app, accountId: String(vault._id), id: String(doc._id) };
}

/** Every document of every simulator collection, as text. */
async function everythingKept(): Promise<string> {
  const names = Object.keys(mongoose.connection.collections).filter((name) => name.startsWith('simulator_') && name !== 'simulator_accounts');
  const rows = await Promise.all(names.map((name) => mongoose.connection.collections[name].find().toArray()));
  return JSON.stringify(rows);
}

describe('signing in', () => {
  it('hands the opened details to the worker and is who the application says it is', async () => {
    const { id, accountId } = await ready();
    workerAnswers(worker, { 'POST /sessions/:id/login': login() });
    const answer = await simulatorSessionService.authenticate(id, accountId, person);
    expect(answer).toMatchObject({ auth_status: 'AUTHENTICATED', auth_code: '', status: 'ACTIVE', account_id: accountId, verified_roles: ['HOST', 'USER'] });
    const [{ body, options }] = calls(worker, 'POST', /login$/);
    expect(body).toEqual({
      adapter: 'PASSWORD_FORM',
      login_url: 'https://mstaging.duncit.com/login',
      identifier: IDENTIFIER,
      phone_extension: '+91',
      secret: SIGN_IN_VALUE,
      storage_key: 'duncit_token',
      graphql_url: 'https://mstaging.duncit.com/graphql',
    });
    expect(options.timeoutMs).toBe(75_000);
    const doc = await SimulatorSessionModel.findById(id).lean();
    expect(doc).toMatchObject({ verified_user_id: 'u-9' });
    expect(doc?.authenticated_at).toBeInstanceOf(Date);
    const kept = await SimulatorAccountModel.findById(accountId).lean();
    expect(kept).toMatchObject({ failures_in_a_row: 0 });
    expect(kept?.last_success_at).toBeInstanceOf(Date);
  });

  it('leaves the password in no document, event or answer, however it goes', async () => {
    for (const outcome of [login(), login({ status: 'FAILED', code: 'WRONG_PASSWORD', identity: null }), login({ status: 'AUTHENTICATION_REQUIRED', code: 'OTP', identity: null })]) {
      const { id, accountId } = await ready();
      workerAnswers(worker, { 'POST /sessions/:id/login': outcome });
      const answer = JSON.stringify(await simulatorSessionService.authenticate(id, accountId, person));
      expect(answer).not.toContain(SIGN_IN_VALUE);
      expect(answer).not.toContain(IDENTIFIER);
    }
    const kept = await everythingKept();
    expect(kept).toContain('USED_FOR_SIGN_IN');
    expect(kept).not.toContain(SIGN_IN_VALUE);
    expect(kept).not.toContain(IDENTIFIER);
  });

  it('fails a sign-in whose real roles are not the ones the account is for', async () => {
    const { id, accountId } = await ready({ expected_roles: ['HOST', 'VENUE_OWNER'] });
    workerAnswers(worker, { 'POST /sessions/:id/login': login() });
    expect(await simulatorSessionService.authenticate(id, accountId, person)).toMatchObject({ auth_status: 'FAILED', auth_code: 'ROLE_MISMATCH', verified_roles: [], status: 'ACTIVE' });
    expect(await SimulatorSessionModel.findById(id).lean()).toMatchObject({ verified_user_id: '', authenticated_at: null });
    expect(await SimulatorAccountModel.findById(accountId).lean()).toMatchObject({ failures_in_a_row: 1, last_failure_code: 'ROLE_MISMATCH' });
    const [line] = await events({ type: 'SIGN_IN' });
    expect(line).toMatchObject({ category: 'AUTHENTICATION', result: 'FAILED', error_code: 'ROLE_MISMATCH', account_id: accountId });
  });

  it('keeps a refusal by the application as an outcome', async () => {
    const { id, accountId } = await ready();
    workerAnswers(worker, { 'POST /sessions/:id/login': login({ status: 'FAILED', code: 'WRONG_PASSWORD', identity: null }) });
    expect(await simulatorSessionService.authenticate(id, accountId, person)).toMatchObject({ auth_status: 'FAILED', auth_code: 'WRONG_PASSWORD', status: 'ACTIVE' });
  });

  it('is signed in as nobody in particular when the application does not say who', async () => {
    const { id, accountId } = await ready();
    workerAnswers(worker, { 'POST /sessions/:id/login': login({ identity: null }) });
    expect(await simulatorSessionService.authenticate(id, accountId, person)).toMatchObject({ auth_status: 'AUTHENTICATED', verified_roles: [] });
    expect(await SimulatorSessionModel.findById(id).lean()).toMatchObject({ verified_user_id: '' });
  });

  it('opens the front page of an application that has no sign-in path', async () => {
    const app = await application({ login_path: '' });
    const vault = await account(app, person, { auth_type: 'PHONE_PASSWORD' });
    const doc = await session(person, { application_id: String(app._id), application_key: app.key, mode: 'HYBRID' });
    workerAnswers(worker, { 'POST /sessions/:id/login': login() });
    await simulatorSessionService.authenticate(String(doc._id), String(vault._id), person);
    expect(calls(worker, 'POST', /login$/)[0].body).toMatchObject({ login_url: 'https://mstaging.duncit.com/', adapter: 'PHONE_PASSWORD_FORM' });
  });

  it.each([
    ['one that is signed in already', { auth_status: 'AUTHENTICATED' as const }, 'ALREADY_SIGNED_IN'],
    ['one that is being recorded', { recording_id: 'a'.repeat(24) }, 'RECORDING'],
  ])('refuses %s', async (_name, over, reason) => {
    const { id, accountId } = await ready({}, over);
    expect(await refusal(simulatorSessionService.authenticate(id, accountId, person))).toMatchObject({ code: 'CONFLICT', reason });
    expect(worker).not.toHaveBeenCalled();
  });

  it('refuses somebody else’s session, and an account of another application', async () => {
    const { id, accountId } = await ready();
    expect(await refusal(simulatorSessionService.authenticate(id, accountId, actor()))).toMatchObject({ code: 'NOT_FOUND' });
    const other = await account(await application(), person);
    expect(await refusal(simulatorSessionService.authenticate(id, String(other._id), person))).toMatchObject({ reason: 'ACCOUNT_MISMATCH' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('refuses an AI on a session a person has taken over', async () => {
    const { id, accountId } = await ready({}, { mode: 'HYBRID', control: 'HUMAN' });
    expect(await refusal(simulatorSessionService.authenticate(id, accountId, asAi(person)))).toMatchObject({ reason: 'HUMAN_CONTROL' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('happens as part of a launch that names an account', async () => {
    const app = await application();
    const vault = await account(app, person);
    workerAnswers(worker, { 'POST /sessions': info(), 'POST /sessions/:id/login': login() });
    const opened = await simulatorSessionService.launch({ application_id: String(app._id), device_id: String((await device())._id), account_id: String(vault._id), mode: 'MANUAL' }, person);
    expect(opened).toMatchObject({ auth_status: 'AUTHENTICATED', account_label: vault.label });
  });
});

describe('a launch whose sign-in breaks', () => {
  it('closes the browser it opened, says why, and frees the place', async () => {
    const app = await application();
    const vault = await account(app, person);
    workerAnswers(worker, { 'POST /sessions': info(), 'POST /sessions/:id/login': new Error('no answer'), 'DELETE /sessions/:id': {} });
    const body = { application_id: String(app._id), device_id: String((await device())._id), account_id: String(vault._id), mode: 'MANUAL' };
    await expect(simulatorSessionService.launch(body, person)).rejects.toThrow('no answer');
    expect(await SimulatorSessionModel.findOne().lean()).toMatchObject({ status: 'CLOSED', close_reason: 'SIGN_IN_FAILED' });
    expect(calls(worker, 'DELETE', /sessions/)[0].body).toEqual({ reason: 'SIGN_IN_FAILED' });
    workerAnswers(worker, { 'POST /sessions': info(), 'POST /sessions/:id/login': login() });
    expect(await simulatorSessionService.launch(body, person)).toMatchObject({ auth_status: 'AUTHENTICATED' });
  });
});

describe('a sign-in a person has to finish', () => {
  async function waiting() {
    const made = await ready();
    workerAnswers(worker, { 'POST /sessions/:id/login': login({ status: 'AUTHENTICATION_REQUIRED', code: 'ONE_TIME_CODE', identity: null }) });
    const answer = await simulatorSessionService.authenticate(made.id, made.accountId, person);
    return { ...made, answer };
  }

  it('waits, without counting as a success or a failure of the account', async () => {
    const { answer, accountId } = await waiting();
    expect(answer).toMatchObject({ status: 'AUTHENTICATION_REQUIRED', auth_status: 'AUTHENTICATION_REQUIRED', auth_code: 'ONE_TIME_CODE', live: true });
    expect(await SimulatorAccountModel.findById(accountId).lean()).toMatchObject({ last_success_at: null, last_failure_at: null, failures_in_a_row: 0 });
    expect((await events({ type: 'PERSON_NEEDED' }))[0]).toMatchObject({ result: 'OK', error_code: 'ONE_TIME_CODE' });
  });

  it('is signed in once the application says who it is', async () => {
    const { id, accountId } = await waiting();
    workerAnswers(worker, { 'POST /sessions/:id/identity': { identity: { user_id: 'u-1', roles: ['HOST'] } } });
    expect(await simulatorSessionService.confirmSignIn(id, person)).toMatchObject({ status: 'ACTIVE', auth_status: 'AUTHENTICATED', verified_roles: ['HOST'] });
    expect(calls(worker, 'POST', /identity$/)[0].body).toEqual({ storage_key: 'duncit_token', graphql_url: 'https://mstaging.duncit.com/graphql' });
    expect((await SimulatorAccountModel.findById(accountId).lean())?.last_success_at).toBeInstanceOf(Date);
  });

  it('keeps waiting while nobody is signed in, and checks the roles of whoever is', async () => {
    const { id } = await waiting();
    workerAnswers(worker, { 'POST /sessions/:id/identity': { identity: null } });
    expect(await simulatorSessionService.confirmSignIn(id, person)).toMatchObject({ status: 'AUTHENTICATION_REQUIRED', auth_code: 'VERIFICATION_PENDING' });
    workerAnswers(worker, { 'POST /sessions/:id/identity': { identity: { user_id: 'u-1', roles: ['USER'] } } });
    expect(await simulatorSessionService.confirmSignIn(id, person)).toMatchObject({ auth_status: 'FAILED', auth_code: 'ROLE_MISMATCH' });
  });

  it('asks for the account’s automation use in a session that is not manual', async () => {
    const { id, accountId } = await waiting();
    await SimulatorSessionModel.updateOne({ _id: id }, { mode: 'HYBRID' });
    await SimulatorAccountModel.updateOne({ _id: accountId }, { allowed_operations: ['MANUAL'] });
    expect(await refusal(simulatorSessionService.confirmSignIn(id, person))).toMatchObject({ reason: 'OPERATION_NOT_ALLOWED' });
  });

  it('is refused on a session that is not waiting, and on somebody else’s', async () => {
    const { id } = await ready();
    expect(await refusal(simulatorSessionService.confirmSignIn(id, person))).toMatchObject({ reason: 'NOT_WAITING' });
    const held = await waiting();
    expect(await refusal(simulatorSessionService.confirmSignIn(held.id, actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});
