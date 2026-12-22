jest.mock('@modules/platform/upload/upload.service', () => ({ uploadToImagekit: jest.fn() }));
jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('../../storeListing.service', () => ({ getStoreListing: jest.fn(), updateStoreListing: jest.fn() }));
jest.mock('../../storeListing.publish', () => ({ publishStoreListing: jest.fn() }));

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import { publishStoreListing } from '../../storeListing.publish';
import { getStoreListing, updateStoreListing } from '../../storeListing.service';
import { storeAssetPlan, syncStoreAssets } from '../../storeAssets.sync';

let root: string;
const put = (relative: string, content: string) => {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const hashOf = (content: string) => createHash('sha256').update(content).digest('hex').slice(0, 10);
const VENUE = 'app/studio-app/store/venue';

beforeEach(() => {
  jest.resetAllMocks();
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'store-assets-'));
  fs.mkdirSync(path.join(root, 'server'));
  jest.spyOn(process, 'cwd').mockReturnValue(path.join(root, 'server'));
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
  (getStoreListing as jest.Mock).mockResolvedValue({});
  (uploadToImagekit as jest.Mock).mockImplementation(async ({ fileName }: { fileName: string }) => ({ url: `https://cdn.test/${fileName}` }));
  (publishStoreListing as jest.Mock).mockResolvedValue({ platform: 'ANDROID', app_details_sent: true, version_details_sent: true });
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('storeAssetPlan', () => {
  it('lists what the repository holds for Google Play, and what is missing, without uploading anything', async () => {
    put(`${VENUE}/icon-512.png`, 'icon');
    put(`${VENUE}/screenshots/play-phone/02.png`, 'b');
    put(`${VENUE}/screenshots/play-phone/01.png`, 'a');
    put(`${VENUE}/screenshots/play-phone/notes.txt`, 'not an image');
    const items = await storeAssetPlan('VENUE', 'ANDROID');
    expect(items).toEqual([
      { field: 'android_icon', label: 'App icon (512×512)', status: 'READY', count: 1, detail: '1 file(s) from icon-512.png.' },
      { field: 'android_feature_graphic', label: 'Feature graphic (1024×500)', status: 'MISSING', count: 0, detail: 'Nothing in app/studio-app/store/venue/feature-graphic.png. Real images are needed.' },
      { field: 'android_phone_screenshots', label: 'Phone screenshots', status: 'READY', count: 2, detail: '2 file(s) from screenshots/play-phone.' },
      { field: 'android_tablet_10_screenshots', label: '10-inch tablet screenshots', status: 'MISSING', count: 0, detail: expect.stringContaining('screenshots/play-tablet') },
    ]);
    expect(uploadToImagekit).not.toHaveBeenCalled();
  });

  it('reads the iPhone set from 6.9-inch, else 6.5-inch, and says so', async () => {
    put(`${VENUE}/screenshots/ios-6.5/01.png`, 'x');
    expect((await storeAssetPlan('VENUE', 'IOS'))[0]).toMatchObject({ field: 'iphone_screenshots', status: 'READY', detail: '1 file(s) from screenshots/ios-6.5.' });
    put(`${VENUE}/screenshots/ios-6.9/01.png`, 'y');
    expect((await storeAssetPlan('VENUE', 'IOS'))[0].detail).toBe('1 file(s) from screenshots/ios-6.9.');
  });

  it('calls a set already in the listing SYNCED when every file’s hash is in the saved URLs', async () => {
    put(`${VENUE}/icon-512.png`, 'icon');
    (getStoreListing as jest.Mock).mockResolvedValue({ android_icon: `https://cdn.test/venue-icon-512-${hashOf('icon')}_x1.png` });
    expect((await storeAssetPlan('VENUE', 'ANDROID'))[0]).toMatchObject({ status: 'SYNCED', detail: 'Already in the Store Listing.' });
    (getStoreListing as jest.Mock).mockResolvedValue({ android_icon: 'https://cdn.test/old-icon.png' });
    expect((await storeAssetPlan('VENUE', 'ANDROID'))[0].status).toBe('READY');
  });

  it('reports every set of an app with no store folder as missing: nothing is invented', async () => {
    const items = await storeAssetPlan('CRM', 'IOS');
    expect(items.map((item) => [item.field, item.status])).toEqual([
      ['iphone_screenshots', 'MISSING'],
      ['ipad_screenshots', 'MISSING'],
    ]);
    expect(items[0].detail).toBe('Nothing in app/crm-app/store/screenshots/ios-6.9. Real images are needed.');
  });

  it('uses the member app’s own folder, and counts an empty folder as missing', async () => {
    fs.mkdirSync(path.join(root, 'app/mobile-app/store/screenshots/play-phone'), { recursive: true });
    put('app/mobile-app/store/feature-graphic.png', 'fg');
    const items = await storeAssetPlan('DUNCIT', 'ANDROID');
    expect(items.find((i) => i.field === 'android_feature_graphic')?.status).toBe('READY');
    expect(items.find((i) => i.field === 'android_phone_screenshots')?.status).toBe('MISSING');
    expect(items.find((i) => i.field === 'android_icon')?.status).toBe('MISSING');
  });
});

describe('syncStoreAssets', () => {
  beforeEach(() => {
    put(`${VENUE}/icon-512.png`, 'icon');
    put(`${VENUE}/screenshots/play-phone/01.png`, 'a');
    put(`${VENUE}/screenshots/play-phone/02.png`, 'b');
  });

  it('uploads each new image with its hash in the name, saves the URLs in the listing, and sends the listing', async () => {
    const result = await syncStoreAssets('VENUE', 'ANDROID', true, 'ops@duncit.com');
    expect(uploadToImagekit).toHaveBeenCalledTimes(3);
    const first = (uploadToImagekit as jest.Mock).mock.calls[0][0];
    expect(first).toMatchObject({ fileName: `venue-android-android_icon-icon-512-${hashOf('icon')}.png`, folder: 'store-listing', tags: ['store-listing', 'venue'] });
    expect(Buffer.isBuffer(first.fileBytes)).toBe(true);
    expect(updateStoreListing).toHaveBeenCalledWith(
      {
        android_icon: `https://cdn.test/venue-android-android_icon-icon-512-${hashOf('icon')}.png`,
        android_phone_screenshots: [
          `https://cdn.test/venue-android-android_phone_screenshots-01-${hashOf('a')}.png`,
          `https://cdn.test/venue-android-android_phone_screenshots-02-${hashOf('b')}.png`,
        ],
      },
      'ops@duncit.com',
      'VENUE',
      'ANDROID'
    );
    expect(publishStoreListing).toHaveBeenCalledWith('VENUE', 'ANDROID', 'ops@duncit.com');
    expect(result).toMatchObject({ sent: true, app_details_sent: true, version_details_sent: true, send_error: '' });
    expect(result.items.map((i) => [i.field, i.status])).toEqual([
      ['android_icon', 'UPLOADED'],
      ['android_feature_graphic', 'MISSING'],
      ['android_phone_screenshots', 'UPLOADED'],
      ['android_tablet_10_screenshots', 'MISSING'],
    ]);
    expect(result.items[2].detail).toBe('2 image(s) uploaded.');
    expect(recordMobileAudit).toHaveBeenCalledWith({
      app: 'VENUE',
      platform: 'ANDROID',
      action: 'ASSETS_SYNCED',
      summary: '2 set(s) uploaded, 2 missing, listing sent',
      actor: 'ops@duncit.com',
    });
  });

  it('uploads nothing a second time when the listing already holds the same files', async () => {
    (getStoreListing as jest.Mock).mockResolvedValue({
      android_icon: `https://cdn.test/x-${hashOf('icon')}_ab.png`,
      android_phone_screenshots: [`https://cdn.test/a-${hashOf('a')}.png`, `https://cdn.test/b-${hashOf('b')}.png`],
    });
    const result = await syncStoreAssets('VENUE', 'ANDROID', true, 'ops');
    expect(uploadToImagekit).not.toHaveBeenCalled();
    expect(updateStoreListing).not.toHaveBeenCalled();
    expect(result.items.filter((i) => i.status === 'SYNCED')).toHaveLength(2);
    expect(publishStoreListing).toHaveBeenCalledTimes(1);
  });

  it('saves the images but sends nothing when asked only to upload', async () => {
    const result = await syncStoreAssets('VENUE', 'ANDROID', false, 'ops');
    expect(updateStoreListing).toHaveBeenCalledTimes(1);
    expect(publishStoreListing).not.toHaveBeenCalled();
    expect(result).toMatchObject({ sent: false, send_error: '' });
  });

  it('keeps the upload and passes on the store’s reason when it refuses the listing', async () => {
    (publishStoreListing as jest.Mock).mockRejectedValueOnce(new Error('Google Play still needs: short description.'));
    const refused = await syncStoreAssets('VENUE', 'ANDROID', true, 'ops');
    expect(updateStoreListing).toHaveBeenCalledTimes(1);
    expect(refused).toMatchObject({ sent: false, send_error: 'Google Play still needs: short description.' });
    expect((recordMobileAudit as jest.Mock).mock.calls[0][0].summary).toBe('2 set(s) uploaded, 2 missing, store refused');
    (publishStoreListing as jest.Mock).mockRejectedValueOnce('quota');
    expect((await syncStoreAssets('VENUE', 'ANDROID', true, 'ops')).send_error).toBe('quota');
  });

  it('sends the App Store sets to the iPhone and iPad fields, and says what the store held back', async () => {
    put(`${VENUE}/screenshots/ios-6.9/01.png`, 'p');
    put(`${VENUE}/screenshots/ipad-13/01.png`, 'q');
    (publishStoreListing as jest.Mock).mockResolvedValue({ platform: 'IOS', app_details_sent: false, version_details_sent: false });
    const result = await syncStoreAssets('VENUE', 'IOS', true, 'ops');
    expect(Object.keys((updateStoreListing as jest.Mock).mock.calls[0][0])).toEqual(['iphone_screenshots', 'ipad_screenshots']);
    expect(result).toMatchObject({ sent: true, app_details_sent: false, version_details_sent: false });
  });

  it('with nothing in the folder, uploads and saves nothing and says every set is missing', async () => {
    const result = await syncStoreAssets('CRM', 'ANDROID', true, 'ops');
    expect(uploadToImagekit).not.toHaveBeenCalled();
    expect(updateStoreListing).not.toHaveBeenCalled();
    expect(result.items.every((item) => item.status === 'MISSING')).toBe(true);
  });
});
