jest.mock('../../mobileApp.state', () => ({ mobileAppState: jest.fn() }));
jest.mock('../../mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));

import { recordMobileAudit } from '../../mobileApp.audit';
import { mobileAppState } from '../../mobileApp.state';
import { setMobileAvailability } from '../../availability';

const state = (availability: string) => ({ availability, updated_by: '', save: jest.fn() });

beforeEach(() => jest.resetAllMocks());

describe('setMobileAvailability', () => {
  it('saves the choice, who made it, and writes it to the audit trail', async () => {
    const doc = state('INDIA');
    (mobileAppState as jest.Mock).mockResolvedValue(doc);
    await expect(setMobileAvailability('CRM', 'IOS', 'GLOBAL', 'ops@duncit.com')).resolves.toBe('GLOBAL');
    expect(mobileAppState).toHaveBeenCalledWith('CRM', 'IOS');
    expect(doc).toMatchObject({ availability: 'GLOBAL', updated_by: 'ops@duncit.com' });
    expect(doc.save).toHaveBeenCalledTimes(1);
    expect(recordMobileAudit).toHaveBeenCalledWith({
      app: 'CRM',
      platform: 'IOS',
      action: 'AVAILABILITY_CHANGED',
      summary: 'Availability set to GLOBAL.',
      actor: 'ops@duncit.com',
    });
  });

  it('does nothing, and records nothing, when it is already that', async () => {
    const doc = state('INDIA');
    (mobileAppState as jest.Mock).mockResolvedValue(doc);
    await expect(setMobileAvailability('CRM', 'ANDROID', 'INDIA', 'ops')).resolves.toBe('INDIA');
    expect(doc.save).not.toHaveBeenCalled();
    expect(recordMobileAudit).not.toHaveBeenCalled();
  });

  it('refuses a choice that is neither India only nor Global, before touching anything', async () => {
    await expect(setMobileAvailability('CRM', 'IOS', 'EUROPE' as never, 'ops')).rejects.toMatchObject({
      message: 'Choose India only or Global.',
    });
    expect(mobileAppState).not.toHaveBeenCalled();
  });
});
