import { publishStoreListing } from '../../storeListing.publish';
import { acquireReleaseLock, freeReleaseLock } from '@modules/platform/mobileApp/releaseLock';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { getStoreListing } from '../../storeListing.service';
import { requirePlayConfig } from '../../playRelease.service';
import { commitEdit, discardEdit, openEdit, playAccessToken } from '../../googlePlay.gateway';
import { applyPlayListing } from '../../googlePlayListing';
import { requireAscConfig } from '../../iosSigning.service';
import { ascToken, findApp } from '../../appStoreConnect.gateway';
import { draftAppInfo, openAppStoreVersion } from '../../ascListing.gateway';
import { writeAppleAppInfo, writeAppleVersionListing } from '../../appleListing';
import { logs } from '@observability/log';

jest.mock('@modules/platform/mobileApp/releaseLock', () => ({ acquireReleaseLock: jest.fn(), freeReleaseLock: jest.fn() }));
jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('../../storeListing.service', () => ({ ...jest.requireActual('../../storeListing.service'), getStoreListing: jest.fn() }));
jest.mock('../../playRelease.service', () => ({ requirePlayConfig: jest.fn() }));
jest.mock('../../googlePlay.gateway', () => ({ openEdit: jest.fn(), commitEdit: jest.fn(), discardEdit: jest.fn(), playAccessToken: jest.fn() }));
jest.mock('../../googlePlayListing', () => ({ ...jest.requireActual('../../googlePlayListing'), applyPlayListing: jest.fn() }));
jest.mock('../../iosSigning.service', () => ({ requireAscConfig: jest.fn() }));
jest.mock('../../appStoreConnect.gateway', () => ({ ascToken: jest.fn(), findApp: jest.fn() }));
jest.mock('../../ascListing.gateway', () => ({ draftAppInfo: jest.fn(), openAppStoreVersion: jest.fn() }));
jest.mock('../../appleListing', () => ({
  ...jest.requireActual('../../appleListing'),
  writeAppleAppInfo: jest.fn(),
  writeAppleVersionListing: jest.fn(),
}));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

/** A listing with everything both stores need. */
const listing = (over: Record<string, unknown> = {}) => ({
  locale: 'en-US',
  name: 'Host Studio',
  subtitle: 'Host pods',
  short_description: 'Host pods and track earnings',
  description: 'Everything a host needs.',
  keywords: 'host,pods',
  whats_new: 'First release',
  copyright: '2026 Duncit',
  primary_category: 'LIFESTYLE',
  privacy_policy_url: 'https://duncit.com/privacy',
  support_url: 'https://duncit.com/support',
  marketing_url: '',
  contact_email: 'ops@duncit.com',
  contact_phone: '+910000000000',
  review_first_name: 'Ops',
  review_last_name: 'Team',
  demo_account_name: '',
  demo_account_password: '',
  demo_account_required: false,
  review_notes: '',
  iphone_screenshots: ['https://img.test/i1.png'],
  ipad_screenshots: ['https://img.test/p1.png'],
  android_phone_screenshots: ['https://img.test/a1.png', 'https://img.test/a2.png'],
  android_tablet_7_screenshots: [],
  android_tablet_10_screenshots: [],
  android_feature_graphic: 'https://img.test/feature.png',
  android_icon: 'https://img.test/icon.png',
  ...over,
});

const play = { account: { client_email: 'svc@test' }, packageName: 'com.duncit.hoststudio' };

beforeEach(() => {
  (getStoreListing as jest.Mock).mockResolvedValue(listing());
  (requirePlayConfig as jest.Mock).mockResolvedValue(play);
  (playAccessToken as jest.Mock).mockResolvedValue('play-token');
  (openEdit as jest.Mock).mockResolvedValue('edit-1');
  (requireAscConfig as jest.Mock).mockResolvedValue({ creds: { key: 'k' }, bundleId: 'com.duncit.hoststudio' });
  (ascToken as jest.Mock).mockReturnValue('asc-token');
  (findApp as jest.Mock).mockResolvedValue({ id: 'asc-app', name: 'Host Studio' });
});

describe('publishStoreListing on Google Play', () => {
  it('writes the whole listing in one edit, commits it, and records who sent it', async () => {
    await expect(publishStoreListing('HOST', 'ANDROID', 'ops@duncit.com')).resolves.toEqual({
      platform: 'ANDROID',
      app_details_sent: true,
      version_details_sent: true,
    });
    expect(requirePlayConfig).toHaveBeenCalledWith('HOST');
    expect(getStoreListing).toHaveBeenCalledWith('HOST', 'ANDROID');
    expect(applyPlayListing).toHaveBeenCalledWith(
      'play-token',
      'com.duncit.hoststudio',
      'edit-1',
      expect.objectContaining({ title: 'Host Studio', images: expect.objectContaining({ featureGraphic: ['https://img.test/feature.png'] }) })
    );
    expect(commitEdit).toHaveBeenCalledWith('play-token', 'com.duncit.hoststudio', 'edit-1');
    expect(discardEdit).not.toHaveBeenCalled();
    expect(acquireReleaseLock).toHaveBeenCalledWith('HOST', 'ANDROID', expect.stringMatching(/^listing:ops@duncit\.com:/), 600_000);
    expect(freeReleaseLock).toHaveBeenCalledWith('HOST', 'ANDROID', (acquireReleaseLock as jest.Mock).mock.calls[0][2]);
    expect(recordMobileAudit).toHaveBeenCalledWith({
      app: 'HOST',
      platform: 'ANDROID',
      action: 'LISTING_PUBLISHED',
      summary: 'listing sent to Google Play',
      actor: 'ops@duncit.com',
    });
  });

  it('throws the edit away when Google refuses part of it, so nothing half-done goes live', async () => {
    (applyPlayListing as jest.Mock).mockRejectedValue(new Error('Google refused the feature graphic'));
    await expect(publishStoreListing('HOST', 'ANDROID', 'ops@duncit.com')).rejects.toThrow('Google refused the feature graphic');
    expect(discardEdit).toHaveBeenCalledWith('play-token', 'com.duncit.hoststudio', 'edit-1');
    expect(commitEdit).not.toHaveBeenCalled();
    expect(recordMobileAudit).not.toHaveBeenCalled();
    expect(logs.server.error).toHaveBeenCalledWith('appBuild', 'storeListingPublish', expect.objectContaining({ app: 'HOST', platform: 'ANDROID' }));
    expect(freeReleaseLock).toHaveBeenCalled();
  });

  it('refuses a listing that misses what Google Play needs, before opening an edit', async () => {
    (getStoreListing as jest.Mock).mockResolvedValue(listing({ android_feature_graphic: '' }));
    await expect(publishStoreListing('HOST', 'ANDROID', 'ops@duncit.com')).rejects.toThrow('feature graphic');
    expect(openEdit).not.toHaveBeenCalled();
  });

  it('never runs beside a production release of the same app', async () => {
    (acquireReleaseLock as jest.Mock).mockRejectedValueOnce(new Error('Another production release of this application is still processing.'));
    await expect(publishStoreListing('HOST', 'ANDROID', 'ops@duncit.com')).rejects.toThrow('Another production release');
    expect(requirePlayConfig).not.toHaveBeenCalled();
    expect(freeReleaseLock).not.toHaveBeenCalled();
  });
});

describe('publishStoreListing on the App Store', () => {
  it('writes both halves when the app has a draft and an open version', async () => {
    (draftAppInfo as jest.Mock).mockResolvedValue('info-1');
    (openAppStoreVersion as jest.Mock).mockResolvedValue({ id: 'ver-1', first: true });
    await expect(publishStoreListing('HOST', 'IOS', 'ops@duncit.com')).resolves.toEqual({
      platform: 'IOS',
      app_details_sent: true,
      version_details_sent: true,
    });
    expect(findApp).toHaveBeenCalledWith('asc-token', 'com.duncit.hoststudio');
    expect(draftAppInfo).toHaveBeenCalledWith('asc-token', 'asc-app');
    expect(writeAppleAppInfo).toHaveBeenCalledWith('asc-token', 'info-1', expect.objectContaining({ name: 'Host Studio', primaryCategory: 'LIFESTYLE' }));
    expect(writeAppleVersionListing).toHaveBeenCalledWith(
      'asc-token',
      { id: 'ver-1', first: true },
      expect.objectContaining({ ipad_screenshots: ['https://img.test/p1.png'] }),
      expect.objectContaining({ description: 'Everything a host needs.' })
    );
    expect(recordMobileAudit).toHaveBeenCalledWith(
      expect.objectContaining({ platform: 'IOS', action: 'LISTING_PUBLISHED', summary: 'app details sent; version details sent' })
    );
  });

  it('sends only what App Store Connect lets it edit, and says what waits', async () => {
    (draftAppInfo as jest.Mock).mockResolvedValue(null);
    (openAppStoreVersion as jest.Mock).mockResolvedValue({ id: 'ver-2', first: false });
    await expect(publishStoreListing('HOST', 'IOS', 'ops@duncit.com')).resolves.toEqual({
      platform: 'IOS',
      app_details_sent: false,
      version_details_sent: true,
    });
    expect(writeAppleAppInfo).not.toHaveBeenCalled();
    expect(recordMobileAudit).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'app details wait for the next version; version details sent' })
    );
  });

  it('sends nothing, and says so, for a live app with no draft and no open version', async () => {
    (draftAppInfo as jest.Mock).mockResolvedValue(null);
    (openAppStoreVersion as jest.Mock).mockResolvedValue(null);
    await expect(publishStoreListing('HOST', 'IOS', 'ops@duncit.com')).resolves.toEqual({
      platform: 'IOS',
      app_details_sent: false,
      version_details_sent: false,
    });
    expect(writeAppleAppInfo).not.toHaveBeenCalled();
    expect(writeAppleVersionListing).not.toHaveBeenCalled();
    expect(recordMobileAudit).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'app details wait for the next version; version details wait for the next version' })
    );
  });

  it('names the step to take when App Store Connect has no app for the bundle yet', async () => {
    (findApp as jest.Mock).mockResolvedValue(null);
    await expect(publishStoreListing('HOST', 'IOS', 'ops@duncit.com')).rejects.toThrow(
      'No App Store Connect app uses com.duncit.hoststudio yet — create it under Apps → New App first.'
    );
    expect(draftAppInfo).not.toHaveBeenCalled();
    expect(freeReleaseLock).toHaveBeenCalledWith('HOST', 'IOS', expect.any(String));
  });

  it('refuses a listing that misses what App Review needs', async () => {
    (getStoreListing as jest.Mock).mockResolvedValue(listing({ iphone_screenshots: [] }));
    await expect(publishStoreListing('HOST', 'IOS', 'ops@duncit.com')).rejects.toThrow('iPhone screenshots');
    expect(findApp).not.toHaveBeenCalled();
  });
});
