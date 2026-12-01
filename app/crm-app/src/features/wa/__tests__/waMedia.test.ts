import { uploadFile } from '@/services/upload';
import { uploadWaFile } from '../waMedia';

jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));

/** What an uploaded file becomes in a message. */

const upload = uploadFile as jest.Mock;

describe('uploadWaFile', () => {
  beforeEach(() => upload.mockReset().mockResolvedValue('https://cdn.duncit.com/x'));

  it('carries a file as the kind its type makes, and as a document when WhatsApp names no kind for it', async () => {
    const file = { uri: 'file:///x', name: 'x', size: 10 };
    const onProgress = jest.fn();
    expect(await uploadWaFile({ ...file, type: 'video/mp4' }, onProgress)).toEqual({
      kind: 'VIDEO',
      media_url: 'https://cdn.duncit.com/x',
      file_name: 'x',
      mime_type: 'video/mp4',
    });
    expect(await uploadWaFile({ ...file, type: 'application/zip' }, onProgress)).toMatchObject({
      kind: 'DOCUMENT',
      mime_type: 'application/zip',
    });
    expect(upload).toHaveBeenLastCalledWith(
      { uri: 'file:///x', name: 'x', type: 'application/zip' },
      'crm/whatsapp',
      { onProgress },
    );
  });

  it('is refused with the upload’s own error', async () => {
    upload.mockRejectedValue(new Error('Upload failed (HTTP 500)'));
    await expect(
      uploadWaFile({ uri: 'file:///x', name: 'x', type: 'image/png', size: 1 }, jest.fn()),
    ).rejects.toThrow('Upload failed (HTTP 500)');
  });
});
