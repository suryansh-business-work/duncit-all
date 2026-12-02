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

  it('fails loudly for an icon the server does not bundle', async () => {
    await expect(uploadLineIcon('kayaking')).rejects.toThrow(/ENOENT/);
  });
});
