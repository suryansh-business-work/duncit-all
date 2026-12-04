import { readFileSync } from 'node:fs';
import path from 'node:path';

const mockUpload = jest.fn();
jest.mock('@modules/platform/upload/upload.service', () => ({ uploadToImagekit: (...args: unknown[]) => mockUpload(...args) }));

import { LINE_ICON_DIR, uploadLineIcon } from '../../category.lineIcons.migration';

describe('uploadLineIcon', () => {
  it('uploads the bundled PNG unchanged to the line-icons folder as the server, and answers its URL', async () => {
    mockUpload.mockResolvedValue({ url: 'https://ik.imagekit.io/d/categories/line-icons/yoga.png', fileId: 'f1' });
    await expect(uploadLineIcon('yoga')).resolves.toBe('https://ik.imagekit.io/d/categories/line-icons/yoga.png');
    const [opts] = mockUpload.mock.calls[0];
    expect(opts).toMatchObject({
      fileName: 'yoga.png',
      folder: '/categories/line-icons',
      meta: { surface: 'SYSTEM', source: 'UPLOAD', mimeType: 'image/png' },
    });
    // The exact bytes on disk: no recompression that could drop the alpha channel.
    expect(Buffer.compare(opts.fileBytes, readFileSync(path.join(LINE_ICON_DIR, 'yoga.png')))).toBe(0);
  });

  it('keeps the icon on the VPS media store when the server has no ImageKit account', async () => {
    mockUpload.mockReset();
    mockUpload
      .mockRejectedValueOnce(Object.assign(new Error('ImageKit is not configured'), { extensions: { code: 'CONFIG_ERROR' } }))
      .mockResolvedValueOnce({ url: 'https://staging.duncit.com/media/cultural.png', fileId: 'vps:cultural.png' });
    await expect(uploadLineIcon('cultural')).resolves.toBe('https://staging.duncit.com/media/cultural.png');
    expect(mockUpload).toHaveBeenCalledTimes(2);
    expect(mockUpload.mock.calls[0][0]).not.toHaveProperty('storage');
    expect(mockUpload.mock.calls[1][0]).toMatchObject({ storage: 'VPS', fileName: 'cultural.png', folder: '/categories/line-icons' });
  });

  it('fails the run on any other upload error, so the next boot tries again', async () => {
    mockUpload.mockReset();
    mockUpload.mockRejectedValueOnce(Object.assign(new Error('ImageKit is down'), { extensions: { code: 'UPSTREAM' } }));
    await expect(uploadLineIcon('yoga')).rejects.toThrow('ImageKit is down');
    expect(mockUpload).toHaveBeenCalledTimes(1);
  });

  it('fails loudly for an icon the server does not bundle', async () => {
    await expect(uploadLineIcon('kayaking')).rejects.toThrow(/ENOENT/);
  });
});
