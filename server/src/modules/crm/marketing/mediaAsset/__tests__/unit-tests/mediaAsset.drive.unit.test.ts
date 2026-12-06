/**
 * A Google Drive file link given to the Media Library: only a Google address
 * is read as one, the file must be the family its kind holds, and the bytes
 * are written to disk with a cap — never past it.
 */
jest.mock('@modules/ai/reel/reel.drive', () => ({
  ...jest.requireActual('@modules/ai/reel/reel.drive'),
  driveFile: jest.fn(),
  driveContent: jest.fn(),
  driveAccessAdvice: jest.fn(async () => 'Share it with reels@sa.test (Viewer).'),
}));

import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { driveContent, driveFile, type DriveEntry } from '@modules/ai/reel/reel.drive';
import { downloadDriveFile, driveFileFor, driveFileIdOf } from '../../mediaAsset.drive';

const file = driveFile as jest.MockedFunction<typeof driveFile>;
const content = driveContent as jest.MockedFunction<typeof driveContent>;
const ID = '1AbCdEfGhIjKlMnOp';

const entry = (kind: DriveEntry['kind'], size = 10): DriveEntry => ({ id: ID, name: 'clip.mp4', mime_type: 'video/mp4', kind, size_bytes: size, duration_ms: 0, width: 0, height: 0 });

beforeEach(() => {
  file.mockReset();
  content.mockReset();
});

describe('driveFileIdOf', () => {
  it.each([
    [`https://drive.google.com/file/d/${ID}/view?usp=sharing`, ID],
    [`https://drive.google.com/open?id=${ID}`, ID],
    [`https://docs.google.com/uc?id=${ID}&export=download`, ID],
  ])('reads the id out of %s', (link, id) => {
    expect(driveFileIdOf(link)).toBe(id);
  });

  it.each(['https://ik.imagekit.io/d/a.png', 'not a link', ID, 'https://google.com/maps'])('leaves %s alone', (raw) => {
    expect(driveFileIdOf(raw)).toBeNull();
  });
});

describe('driveFileFor', () => {
  it('hands back a file of the family the kind holds', async () => {
    file.mockResolvedValueOnce(entry('VIDEO'));
    await expect(driveFileFor(ID, 'VIDEO')).resolves.toMatchObject({ id: ID, kind: 'VIDEO' });
    file.mockResolvedValueOnce(entry('IMAGE'));
    await expect(driveFileFor(ID, 'LOGO')).resolves.toMatchObject({ kind: 'IMAGE' });
  });

  it('refuses a folder, and a file Reel Studio cannot play', async () => {
    file.mockResolvedValueOnce(entry('FOLDER'));
    await expect(driveFileFor(ID, 'VIDEO')).rejects.toThrow('url: That Google Drive link is not a picture, video or sound file. To use a whole folder, add it as a Drive folder.');
    file.mockResolvedValueOnce(null);
    await expect(driveFileFor(ID, 'VIDEO')).rejects.toThrow('url: That Google Drive link is not a picture');
  });

  it('refuses a file of another family, naming what it is', async () => {
    file.mockResolvedValueOnce(entry('AUDIO'));
    await expect(driveFileFor(ID, 'PHOTO')).rejects.toThrow('url: That Google Drive file is a sound file; the kind PHOTO needs a picture.');
    file.mockResolvedValueOnce(entry('VIDEO'));
    await expect(driveFileFor(ID, 'AUDIO')).rejects.toThrow('url: That Google Drive file is a video; the kind AUDIO needs a sound file.');
  });
});

describe('downloadDriveFile', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'media-drive-'));
  });
  afterEach(async () => {
    await fsp.rm(dir, { recursive: true, force: true });
  });

  it('writes the bytes Drive hands over', async () => {
    content.mockResolvedValueOnce(new Response('hello clip'));
    const dest = path.join(dir, 'a');
    await downloadDriveFile(entry('VIDEO'), dest, 100);
    expect(await fsp.readFile(dest, 'utf8')).toBe('hello clip');
    expect(content).toHaveBeenCalledWith(ID, '', expect.any(AbortSignal));
  });

  it('refuses a file Drive says is too big, before downloading', async () => {
    await expect(downloadDriveFile(entry('VIDEO', 3 * 1024 * 1024), path.join(dir, 'b'), 2 * 1024 * 1024)).rejects.toThrow('url: The file is larger than 2 MB.');
    expect(content).not.toHaveBeenCalled();
  });

  it('stops a download that runs past the cap', async () => {
    content.mockResolvedValueOnce(new Response('x'.repeat(50)));
    await expect(downloadDriveFile(entry('VIDEO', 0), path.join(dir, 'c'), 10)).rejects.toThrow('url: The file is larger than 0 MB.');
  });

  it('says so when Drive refuses the file', async () => {
    content.mockResolvedValueOnce(new Response('no', { status: 403 }));
    await expect(downloadDriveFile(entry('VIDEO'), path.join(dir, 'd'), 100)).rejects.toThrow("url: Google Drive would not hand over that file (HTTP 403). Share it with reels@sa.test (Viewer).");
    content.mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(downloadDriveFile(entry('VIDEO'), path.join(dir, 'e'), 100)).rejects.toThrow('(HTTP 200)');
  });
});
