jest.mock('@observability/log', () => ({
  SERVER_ENV: 'production',
  logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } },
}));
jest.mock('@modules/platform/upload/safeDownload', () => ({
  ...jest.requireActual('@modules/platform/upload/safeDownload'),
  downloadToFile: jest.fn(),
}));
jest.mock('@modules/platform/upload/upload.service', () => ({
  uploadCapBytes: jest.fn(),
  uploadSpooledFileToImagekit: jest.fn(),
}));
jest.mock('@modules/ai/aiMonitoring/aiMonitoring.service', () => ({ mediaScanService: { record: jest.fn() } }));

import fs from 'node:fs';
import { downloadToFile } from '@modules/platform/upload/safeDownload';
import { uploadCapBytes, uploadSpooledFileToImagekit } from '@modules/platform/upload/upload.service';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { importUploadFromUrl, nameWithExtension } from '../../uploadedFile.import';

const download = downloadToFile as jest.Mock;
const spooled = uploadSpooledFileToImagekit as jest.Mock;
const cap = uploadCapBytes as jest.Mock;
const scan = mediaScanService.record as jest.Mock;
const META = { userId: 'u1', surface: 'PORTALS', origin: 'uploads.duncit.com', source: 'IMPORT' as const };

/** A download that writes `body`, after asking for the cap by `contentType`. */
const downloads = (body: string, contentType: string) =>
  download.mockImplementation(async (_url: URL, opts: { destPath: string; capFor: (type: string) => Promise<number> }) => {
    await opts.capFor(contentType);
    fs.writeFileSync(opts.destPath, body);
    return { bytes: body.length, contentType, finalUrl: _url };
  });

beforeEach(() => {
  cap.mockResolvedValue(1000);
  scan.mockResolvedValue(undefined);
  spooled.mockImplementation(async (opts: { fileName: string }) => ({
    uploaded: { url: `https://ik.test/${opts.fileName}`, fileId: 'ik-1' },
    fileName: opts.fileName,
    isImage: /\.(png|jpg)$/.test(opts.fileName),
  }));
});

describe('nameWithExtension', () => {
  it('keeps a name that has an extension and gives one to a name that has none', () => {
    expect(nameWithExtension('a.mp4', 'image/png')).toBe('a.mp4');
    expect(nameWithExtension('logo', 'image/png')).toBe('logo.png');
    expect(nameWithExtension('blob', 'application/x-unknown')).toBe('blob');
  });
});

describe('importUploadFromUrl', () => {
  it('names the file from the link, caps it by its type and stores it like a picked file', async () => {
    downloads('png-bytes', 'image/png');
    const res = await importUploadFromUrl({ url: 'https://cdn.example.com/brand/My%20Logo', folder: '/branding/login', userId: 'u1', meta: META });

    expect(res).toEqual({ url: 'https://ik.test/My_Logo.png', fileId: 'ik-1' });
    expect(cap).toHaveBeenCalledWith('My_Logo.png', 'PORTALS');
    const sent = spooled.mock.calls[0][0];
    expect(sent).toMatchObject({
      fileName: 'My_Logo.png',
      bytes: 9,
      folder: '/production/branding/login',
      surface: 'PORTALS',
      meta: { ...META, source: 'IMPORT', imported: true, mimeType: 'image/png' },
    });
    // The spooled copy is removed once stored.
    expect(fs.existsSync(sent.filePath)).toBe(false);
    expect(scan).toHaveBeenCalledWith({
      url: 'https://ik.test/My_Logo.png',
      fileName: 'My_Logo.png',
      folder: '/production/branding/login',
      surface: 'PORTALS',
      userId: 'u1',
    });
  });

  it('prefers the name it was given, keeps an MCP import MCP, and does not scan a video', async () => {
    downloads('mp4', 'video/mp4');
    await importUploadFromUrl({ url: 'https://cdn.example.com/x', fileName: ' teaser cut ', userId: 'u2', meta: { ...META, source: 'MCP' } });
    expect(spooled.mock.calls[0][0]).toMatchObject({ fileName: 'teaser_cut.mp4', meta: { source: 'MCP', imported: true } });
    expect(scan).not.toHaveBeenCalled();
  });

  it('falls back to a generated name when the link names nothing', async () => {
    downloads('x', 'image/jpeg');
    await importUploadFromUrl({ url: 'https://cdn.example.com/', userId: 'u3', meta: META });
    expect(spooled.mock.calls[0][0].fileName).toMatch(/^import-\d+\.jpg$/);
  });

  it('never sends a private image to the AI scan', async () => {
    downloads('png', 'image/png');
    await importUploadFromUrl({ url: 'https://cdn.example.com/proof.png', folder: '/payment-evidence', userId: 'u4', meta: META });
    expect(spooled.mock.calls[0][0].folder).toBe('/production/payment_evidence/u4/evidence');
    expect(scan).not.toHaveBeenCalled();
  });

  it('refuses an empty file and still cleans up', async () => {
    downloads('', 'image/png');
    await expect(importUploadFromUrl({ url: 'https://cdn.example.com/a.png', userId: 'u5', meta: META })).rejects.toMatchObject({
      message: 'url: The link returned an empty file.',
      extensions: { code: 'BAD_USER_INPUT', field: 'url' },
    });
    expect(spooled).not.toHaveBeenCalled();
    const tmp = download.mock.calls[0][1].destPath as string;
    expect(fs.existsSync(tmp)).toBe(false);
  });

  it('refuses a link that is not https before downloading anything', async () => {
    await expect(importUploadFromUrl({ url: 'http://cdn.example.com/a.png', userId: 'u6', meta: META })).rejects.toThrow(
      'Give an https link to a file.'
    );
    expect(download).not.toHaveBeenCalled();
  });
});
