/**
 * A Drive library folder is read live: linking one needs a real Drive folder,
 * and a sub-folder is listed only when it really sits inside the linked one —
 * so a library folder cannot open some other folder Drive happens to share.
 */
jest.mock('@modules/ai/reel/reel.drive', () => ({ ...jest.requireActual('@modules/ai/reel/reel.drive'), driveFile: jest.fn() }));
jest.mock('@modules/ai/reel/reel.service', () => ({ reelService: { driveFolder: jest.fn() } }));
jest.mock('@modules/platform/googleDrive/googleDrive.client', () => ({ driveRequest: jest.fn() }));

import { driveFile } from '@modules/ai/reel/reel.drive';
import { reelService } from '@modules/ai/reel/reel.service';
import { driveRequest } from '@modules/platform/googleDrive/googleDrive.client';
import { assertDriveFolder, driveListing, isInsideDriveFolder } from '../../mediaFolder.drive';

const file = driveFile as jest.MockedFunction<typeof driveFile>;
const listing = reelService.driveFolder as jest.Mock;
const request = driveRequest as jest.Mock;

const entry = (kind: 'FOLDER' | 'VIDEO') => ({ id: 'root', name: 'Shoot', mime_type: '', kind, size_bytes: 0, duration_ms: 0, width: 0, height: 0 });
/** Each id's parent, as Drive would answer `fields=parents`. */
const tree = (parents: Record<string, string | undefined>) =>
  request.mockImplementation(async (filePath: string) => {
    const parent = parents[decodeURIComponent(filePath.replace('/files/', ''))];
    return parent ? { parents: [parent] } : {};
  });

beforeEach(() => {
  file.mockReset();
  listing.mockReset().mockResolvedValue({ id: 'x', name: 'x', entries: [], truncated: false });
  request.mockReset();
});

describe('assertDriveFolder', () => {
  it('passes a folder the Duncit account can open', async () => {
    file.mockResolvedValueOnce(entry('FOLDER'));
    await expect(assertDriveFolder('root')).resolves.toBeUndefined();
  });

  it('refuses a file, or nothing at all', async () => {
    file.mockResolvedValueOnce(entry('VIDEO'));
    await expect(assertDriveFolder('root')).rejects.toThrow('drive_url: That Google Drive link is not a folder.');
    file.mockResolvedValueOnce(null);
    await expect(assertDriveFolder('root')).rejects.toThrow('drive_url: That Google Drive link is not a folder.');
  });
});

describe('isInsideDriveFolder', () => {
  it('is true for the folder itself without asking Drive', async () => {
    expect(await isInsideDriveFolder('root', 'root')).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });

  it('walks up the parents to the linked folder', async () => {
    tree({ c: 'b', b: 'root' });
    expect(await isInsideDriveFolder('c', 'root')).toBe(true);
    expect(request).toHaveBeenCalledWith('/files/c', { query: { fields: 'parents' }, what: 'that folder' });
  });

  it('is false for a folder elsewhere in Drive', async () => {
    tree({ other: 'mydrive' });
    expect(await isInsideDriveFolder('other', 'root')).toBe(false);
  });

  it('gives up past ten folders deep', async () => {
    const parents: Record<string, string> = {};
    for (let i = 0; i < 20; i += 1) parents[`f${i}`] = `f${i + 1}`;
    tree(parents);
    expect(await isInsideDriveFolder('f0', 'f19')).toBe(false);
    expect(request).toHaveBeenCalledTimes(11);
  });
});

describe('driveListing', () => {
  it('lists the linked folder when no sub-folder is named', async () => {
    await driveListing('root');
    await driveListing('root', '  ');
    await driveListing('root', 'root');
    expect(listing.mock.calls).toEqual([['root'], ['root'], ['root']]);
    expect(request).not.toHaveBeenCalled();
  });

  it('lists a sub-folder inside the linked one', async () => {
    tree({ sub: 'root' });
    await driveListing('root', 'sub');
    expect(listing).toHaveBeenCalledWith('sub');
  });

  it('refuses a folder outside the linked one, and lists nothing', async () => {
    tree({ elsewhere: 'mydrive' });
    await expect(driveListing('root', 'elsewhere')).rejects.toThrow('drive_folder_id: That Google Drive folder is not inside this library folder.');
    expect(listing).not.toHaveBeenCalled();
  });
});
