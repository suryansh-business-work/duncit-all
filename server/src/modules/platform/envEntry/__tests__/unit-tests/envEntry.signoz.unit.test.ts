import { signozConnection } from '@modules/platform/signoz/signoz.client';
import { isConnectionTestable, runEnvConnectionCheck } from '../../envEntry.connection';
import { CATEGORY_GROUPS, groupOf } from '../../envEntry.fields';

jest.mock('@modules/platform/signoz/signoz.client', () => ({ signozConnection: jest.fn() }));

const mockConnection = signozConnection as jest.Mock;
const entry = (fields: Record<string, string>) => (name: string) => fields[name] ?? '';

describe('the SIGNOZ environment category', () => {
  it('is the check behind its Test connection button', async () => {
    mockConnection.mockResolvedValue({ ok: true, message: 'Connected to SigNoz v0.127.1', details: [] });
    const str = entry({ url: 'https://signoz.example.test', api_key: 'k' });
    expect(isConnectionTestable('SIGNOZ')).toBe(true);
    await expect(runEnvConnectionCheck('SIGNOZ', str)).resolves.toMatchObject({ ok: true, message: 'Connected to SigNoz v0.127.1' });
    expect(mockConnection).toHaveBeenCalledWith(str);
  });

  it('sits in its own Logs & monitoring sidebar group', () => {
    expect(groupOf('SIGNOZ').key).toBe('OBSERVABILITY');
    expect(CATEGORY_GROUPS.find((group) => group.key === 'OBSERVABILITY')?.categories).toEqual(['SIGNOZ']);
  });
});
