jest.mock('../../ascAvailability.gateway', () => ({ applyAppAvailability: jest.fn() }));
jest.mock('@modules/platform/mobileApp/mobileApp.state', () => ({ mobileAppState: jest.fn() }));
jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { mobileAppState } from '@modules/platform/mobileApp/mobileApp.state';
import { applyAppAvailability } from '../../ascAvailability.gateway';
import { applyAppleAvailability } from '../../appleAvailability';

beforeEach(() => {
  jest.resetAllMocks();
  (mobileAppState as jest.Mock).mockResolvedValue({ availability: 'INDIA' });
});

describe('applyAppleAvailability', () => {
  it('sets the saved availability and says in the audit trail what it wrote', async () => {
    (applyAppAvailability as jest.Mock).mockResolvedValue({ changed: 12, already: false });
    await applyAppleAvailability('CRM', 'asc-token', 'app-1');
    expect(mobileAppState).toHaveBeenCalledWith('CRM', 'IOS');
    expect(applyAppAvailability).toHaveBeenCalledWith('asc-token', 'app-1', 'INDIA');
    expect(recordMobileAudit).toHaveBeenCalledWith({
      app: 'CRM',
      platform: 'IOS',
      action: 'AVAILABILITY_APPLIED',
      summary: 'App Store availability set to INDIA (12 territories written).',
      actor: 'release',
    });
  });

  it('leaves the audit trail alone when Apple already had it right', async () => {
    (applyAppAvailability as jest.Mock).mockResolvedValue({ changed: 0, already: true });
    await applyAppleAvailability('CRM', 't', 'a');
    expect(recordMobileAudit).not.toHaveBeenCalled();
  });

  it('never fails the release: Apple’s refusal is logged and audited with where to set it by hand', async () => {
    (mobileAppState as jest.Mock).mockResolvedValue({ availability: 'GLOBAL' });
    (applyAppAvailability as jest.Mock).mockRejectedValue(new Error('HTTP 409: not allowed'));
    await expect(applyAppleAvailability('DUNCIT', 't', 'a')).resolves.toBeUndefined();
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'appleAvailabilityFailed', { app: 'DUNCIT', availability: 'GLOBAL', reason: 'HTTP 409: not allowed' });
    expect(recordMobileAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AVAILABILITY_APPLIED',
        summary: 'App Store availability was not set to GLOBAL: HTTP 409: not allowed Set the countries in App Store Connect → Pricing and Availability.',
      })
    );
    (applyAppAvailability as jest.Mock).mockRejectedValue('offline');
    await applyAppleAvailability('DUNCIT', 't', 'a');
    expect((recordMobileAudit as jest.Mock).mock.calls[1][0].summary).toContain('offline');
  });
});
