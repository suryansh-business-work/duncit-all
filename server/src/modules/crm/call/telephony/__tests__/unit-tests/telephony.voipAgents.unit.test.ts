jest.mock('../../../vobiz/vobiz.config', () => ({ vobizAuth: jest.fn() }));
jest.mock('../../../vobiz/vobiz.presence', () => ({ listVoipPresence: jest.fn() }));

import { makeContext } from '@test/harness';
import { vobizAuth } from '../../../vobiz/vobiz.config';
import { listVoipPresence } from '../../../vobiz/vobiz.presence';
import { telephonyAppResolvers } from '../../telephonyApps.resolver';

/** Tech portal › Vobiz › Agents: every agent's in-app calling client, for the people who hold the Vobiz credentials. */

const { Query } = telephonyAppResolvers;
const auth = vobizAuth as jest.Mock;
const presence = listVoipPresence as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('crmVoipAgents', () => {
  it('lists every agent client for Tech managers, under this account’s identity', async () => {
    auth.mockResolvedValueOnce({ authId: 'MA9' });
    presence.mockResolvedValue([{ user_id: 'a' }]);
    await expect(Query.crmVoipAgents({}, {}, makeContext({ id: 't', roles: ['TECH_MANAGER'] }))).resolves.toEqual([{ user_id: 'a' }]);
    expect(presence).toHaveBeenLastCalledWith('MA9');
  });

  it('lists with no identity when Vobiz is not set up', async () => {
    auth.mockResolvedValueOnce(null);
    presence.mockResolvedValue([]);
    await expect(Query.crmVoipAgents({}, {}, makeContext({ id: 'b', roles: ['SUPER_ADMIN'] }))).resolves.toEqual([]);
    expect(presence).toHaveBeenLastCalledWith('');
  });

  it('refuses anyone else, an agent included', async () => {
    await expect(Query.crmVoipAgents({}, {}, makeContext({ id: 'c', roles: ['CRM_MANAGER'] }))).rejects.toThrow(/access denied/i);
    expect(presence).not.toHaveBeenCalled();
  });
});
