/**
 * The call API the CRM portal drives: whether calling is set up (and who may
 * fix it in the Tech portal), the agent's live call after a reload, and the
 * controls — which only the agent who placed the call may use.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { get: jest.fn(), activeCallFor: jest.fn() },
}));
jest.mock('./../../call.setup', () => ({ crmCallSetup: jest.fn(), crmAiCallOptions: jest.fn() }));
jest.mock('./../../vobiz/vobiz.token', () => ({ mintVoipToken: jest.fn() }));
jest.mock('./../../vobiz/vobiz.presence', () => ({
  ...jest.requireActual('./../../vobiz/vobiz.presence'),
  listVoipPresence: jest.fn(),
  reportVoipPresence: jest.fn(async () => true),
}));
jest.mock('./../../call.conference', () => ({
  CALL_ACTIONS: ['MUTE', 'UNMUTE', 'HOLD', 'RESUME', 'END'],
  controlCall: jest.fn(),
}));

import { makeContext } from '@test/harness';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { crmAiCallOptions, crmCallSetup } from '../../call.setup';
import { controlCall } from '../../call.conference';
import { crmCallResolvers } from '../../call.resolver';

const store = communicationLogService as unknown as Record<string, jest.Mock>;
const setup = crmCallSetup as jest.Mock;
const aiOptions = crmAiCallOptions as jest.Mock;
const control = controlCall as jest.Mock;

const { Query, Mutation } = crmCallResolvers;
const crm = (id = 'agent1') => makeContext({ id, roles: ['CRM_MANAGER'] });

beforeEach(() => {
  setup.mockResolvedValue({ configured: true, provider: 'VOBIZ' });
  aiOptions.mockResolvedValue({ realtime_available: true });
  store.get.mockResolvedValue({ id: 'log1', type: 'CALL', created_by: 'agent1' });
  control.mockResolvedValue({ ok: true });
});

describe('crmCallSetup', () => {
  it('reads the setup for the signed-in agent, who may not configure carriers', async () => {
    await expect(Query.crmCallSetup({}, {}, crm())).resolves.toEqual({ configured: true, provider: 'VOBIZ' });
    expect(setup).toHaveBeenCalledWith('agent1', false);
  });

  it('lets a super admin or tech manager configure Twilio and Vobiz', async () => {
    await Query.crmCallSetup({}, {}, makeContext({ id: 'boss', roles: ['SUPER_ADMIN'] }));
    expect(setup).toHaveBeenLastCalledWith('boss', true);
    await Query.crmCallSetup({}, {}, makeContext({ id: 'tech', roles: ['TECH_MANAGER', 'CRM_MANAGER'] }));
    expect(setup).toHaveBeenLastCalledWith('tech', true);
  });

  it('is closed to anyone outside CRM', async () => {
    await expect(Query.crmCallSetup({}, {}, makeContext({ roles: ['USER'] }))).rejects.toThrow(/access denied/i);
  });
});

describe('crmAiCallOptions', () => {
  it('gives CRM agents the real-time AI options and refuses everyone else', async () => {
    await expect(Query.crmAiCallOptions({}, {}, crm())).resolves.toEqual({ realtime_available: true });
    await expect(Query.crmAiCallOptions({}, {}, makeContext({ roles: ['USER'] }))).rejects.toThrow(/access denied/i);
  });
});

describe('myActiveCrmCall', () => {
  it("returns the signed-in agent's own live call", async () => {
    store.activeCallFor.mockResolvedValue({ id: 'log1' });
    await expect(Query.myActiveCrmCall({}, {}, crm('agent7'))).resolves.toEqual({ id: 'log1' });
    expect(store.activeCallFor).toHaveBeenCalledWith('agent7');
  });
});

describe('controlCrmCall', () => {
  it('lets the agent who placed the call control it', async () => {
    await expect(Mutation.controlCrmCall({}, { log_id: 'log1', action: 'MUTE' }, crm())).resolves.toEqual({ ok: true });
    expect(control).toHaveBeenCalledWith('log1', 'MUTE');
  });

  it("refuses another agent's call", async () => {
    await expect(Mutation.controlCrmCall({}, { log_id: 'log1', action: 'END' }, crm('agent2'))).rejects.toThrow(/only the agent who placed this call/i);
    expect(control).not.toHaveBeenCalled();
  });

  it("lets a super admin end someone else's call", async () => {
    await Mutation.controlCrmCall({}, { log_id: 'log1', action: 'END' }, makeContext({ id: 'boss', roles: ['SUPER_ADMIN'] }));
    expect(control).toHaveBeenCalledWith('log1', 'END');
  });

  it('refuses an action it does not know', async () => {
    await expect(Mutation.controlCrmCall({}, { log_id: 'log1', action: 'TRANSFER' as never }, crm())).rejects.toThrow(/unknown call action/i);
  });

  it.each([
    ['a missing log', null],
    ['an email log', { id: 'log1', type: 'EMAIL', created_by: 'agent1' }],
  ])('answers NOT_FOUND for %s', async (_label, found) => {
    store.get.mockResolvedValue(found);
    await expect(Mutation.controlCrmCall({}, { log_id: 'log1', action: 'END' }, crm())).rejects.toThrow(/call not found/i);
  });

  it('answers NOT_FOUND for an id the database rejects', async () => {
    store.get.mockRejectedValue(new Error('Cast to ObjectId failed'));
    await expect(Mutation.controlCrmCall({}, { log_id: 'bad', action: 'END' }, crm())).rejects.toThrow(/call not found/i);
  });
});

describe('in-app calling', () => {
  const { mintVoipToken } = jest.requireMock('./../../vobiz/vobiz.token') as { mintVoipToken: jest.Mock };
  const presence = jest.requireMock('./../../vobiz/vobiz.presence') as { reportVoipPresence: jest.Mock };

  it('mints the calling token for the signed-in agent only, and refuses non-CRM users', async () => {
    mintVoipToken.mockResolvedValue({ ok: true, token: 'jwt' });
    await expect(Query.crmVoipToken({}, { user_id: 'someone-else' }, crm('agent7'))).resolves.toEqual({ ok: true, token: 'jwt' });
    expect(mintVoipToken).toHaveBeenCalledWith('agent7');
    await expect(Query.crmVoipToken({}, {}, makeContext({ roles: ['USER'] }))).rejects.toThrow(/access denied/i);
  });

  it('records the reporting agent’s own client state and rejects unknown platforms', async () => {
    await expect(Mutation.reportCrmVoipStatus({}, { platform: 'WEB', registered: true, error: null }, crm('agent2'))).resolves.toBe(true);
    expect(presence.reportVoipPresence).toHaveBeenCalledWith('agent2', 'WEB', true, null);
    await expect(Mutation.reportCrmVoipStatus({}, { platform: 'FAX', registered: true }, crm())).rejects.toThrow('Unknown platform');
    await expect(Mutation.reportCrmVoipStatus({}, { platform: 'IOS', registered: true }, makeContext({ roles: ['USER'] }))).rejects.toThrow(/access denied/i);
  });
});
