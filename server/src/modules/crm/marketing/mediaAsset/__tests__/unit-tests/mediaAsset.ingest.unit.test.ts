/**
 * Turning what a person gave into a library image: the real format and size
 * are read from the bytes (sharp, on real tiny images), an upload already on
 * the Duncit CDN is kept as it is, and any other link is copied onto it.
 */
jest.mock('@modules/platform/upload/upload.service', () => ({ uploadToImagekit: jest.fn() }));
jest.mock('../../../podPromo/banner/banner.images', () => ({ fetchImage: jest.fn() }));
jest.mock('../../mediaAsset.download', () => ({
  ...jest.requireActual('../../mediaAsset.download'),
  downloadPublicImage: jest.fn(),
}));

import sharp from 'sharp';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import { fetchImage } from '../../../podPromo/banner/banner.images';
import { downloadPublicImage } from '../../mediaAsset.download';
import { fileStem, ingestImage, inspectImage, libraryFolder, thumbnailOf } from '../../mediaAsset.ingest';

const upload = uploadToImagekit as jest.MockedFunction<typeof uploadToImagekit>;
const cdnFetch = fetchImage as jest.MockedFunction<typeof fetchImage>;
const download = downloadPublicImage as jest.MockedFunction<typeof downloadPublicImage>;

const make = (format: 'png' | 'jpeg' | 'webp' | 'gif', width = 40, height = 30) =>
  sharp({ create: { width, height, channels: 4, background: '#cc3344' } })
    .toFormat(format)
    .toBuffer();

beforeEach(() => {
  upload.mockReset();
  cdnFetch.mockReset();
  download.mockReset();
});

describe('inspectImage', () => {
  it.each([
    ['png', 'image/png', 'png'],
    ['jpeg', 'image/jpeg', 'jpg'],
    ['webp', 'image/webp', 'webp'],
    ['gif', 'image/gif', 'gif'],
  ] as const)('reads a %s for what it is', async (format, mime, ext) => {
    const bytes = await make(format);
    expect(await inspectImage(bytes)).toEqual({ info: { mime, width: 40, height: 30, size_bytes: bytes.length }, ext });
  });

  it('refuses an SVG even though it is an image', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40"/></svg>');
    await expect(inspectImage(svg)).rejects.toThrow('url: Only PNG, JPEG, WebP and GIF images can be added.');
  });

  it('refuses bytes that are not an image', async () => {
    await expect(inspectImage(Buffer.from('hello, this is text'))).rejects.toThrow('url: The file is not an image the server can read.');
  });

  it('refuses an image smaller than 16 px on a side, and takes exactly 16', async () => {
    await expect(inspectImage(await make('png', 15, 40))).rejects.toThrow('url: The image must be 16 to 10000 pixels on each side.');
    await expect(inspectImage(await make('png', 16, 16))).resolves.toMatchObject({ info: { width: 16, height: 16 } });
  });

  it('refuses more than 10 MB before decoding', async () => {
    await expect(inspectImage(Buffer.alloc(10 * 1024 * 1024 + 1))).rejects.toThrow('url: The image is larger than 10 MB.');
  });
});

describe('helpers', () => {
  it('asks ImageKit for a small rendition, keeping a transformation already named', () => {
    expect(thumbnailOf('https://ik.imagekit.io/d/a.png')).toBe('https://ik.imagekit.io/d/a.png?tr=w-320');
    expect(thumbnailOf('https://ik.imagekit.io/d/a.png?updatedAt=1')).toBe('https://ik.imagekit.io/d/a.png?updatedAt=1&tr=w-320');
    expect(thumbnailOf('https://ik.imagekit.io/d/a.png?tr=w-100')).toBe('https://ik.imagekit.io/d/a.png?tr=w-100');
  });

  it('makes a file name ImageKit keeps as given', () => {
    expect(fileStem('  Diwali / Logo (final)!! ')).toBe('Diwali_Logo_final');
    expect(fileStem('***')).toBe('image');
    expect(fileStem('a'.repeat(90))).toHaveLength(60);
  });

  it('files copies by environment under the library folder', () => {
    expect(libraryFolder()).toMatch(/^\/\w+\/marketing\/media_library$/);
  });
});

describe('ingestImage', () => {
  it('keeps a console upload on the CDN as it is, measured', async () => {
    const bytes = await make('png', 64, 32);
    cdnFetch.mockResolvedValueOnce(bytes);
    const got = await ingestImage('https://ik.imagekit.io/duncit/staging/x/logo.png', { name: 'Logo', kind: 'LOGO' });
    expect(got).toEqual({
      url: 'https://ik.imagekit.io/duncit/staging/x/logo.png',
      thumbnail_url: 'https://ik.imagekit.io/duncit/staging/x/logo.png?tr=w-320',
      file_id: '',
      mime: 'image/png',
      width: 64,
      height: 32,
      size_bytes: bytes.length,
      source: 'UPLOAD',
      source_url: '',
    });
    expect(download).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('refuses a CDN address it cannot read', async () => {
    cdnFetch.mockResolvedValueOnce(null);
    await expect(ingestImage('https://ik.imagekit.io/duncit/gone.png', { name: 'x', kind: 'PHOTO' })).rejects.toThrow('url: That image could not be read from the Duncit CDN.');
  });

  it('copies any other link onto the CDN, tagged by kind', async () => {
    const bytes = await make('jpeg', 100, 80);
    download.mockResolvedValueOnce({ bytes, content_type: 'image/jpeg' });
    upload.mockResolvedValueOnce({ url: 'https://ik.imagekit.io/duncit/staging/marketing/media_library/Hero.jpg', fileId: 'f1', thumbnailUrl: 'https://ik.imagekit.io/thumb.jpg' });
    const got = await ingestImage('https://images.example.com/hero.jpg', { name: 'Hero', kind: 'BACKGROUND' });
    expect(upload).toHaveBeenCalledWith({ fileBytes: bytes, fileName: 'Hero.jpg', folder: libraryFolder(), tags: ['media-library', 'background'] });
    expect(got).toMatchObject({ file_id: 'f1', thumbnail_url: 'https://ik.imagekit.io/thumb.jpg', source: 'LINK', source_url: 'https://images.example.com/hero.jpg', width: 100, height: 80, mime: 'image/jpeg' });
  });

  it('makes its own thumbnail when ImageKit sends none', async () => {
    download.mockResolvedValueOnce({ bytes: await make('webp'), content_type: 'image/webp' });
    upload.mockResolvedValueOnce({ url: 'https://ik.imagekit.io/d/s.webp', fileId: 'f2' });
    expect((await ingestImage('https://x.example.com/s.webp', { name: 'S', kind: 'STICKER' })).thumbnail_url).toBe('https://ik.imagekit.io/d/s.webp?tr=w-320');
  });

  it('never uploads a link that is not an image', async () => {
    download.mockResolvedValueOnce({ bytes: Buffer.from('<html>'), content_type: 'image/png' });
    await expect(ingestImage('https://x.example.com/fake.png', { name: 'F', kind: 'PHOTO' })).rejects.toThrow('url: The file is not an image');
    expect(upload).not.toHaveBeenCalled();
  });

  it('refuses an http link before anything is fetched', async () => {
    await expect(ingestImage('http://ik.imagekit.io/d/a.png', { name: 'x', kind: 'LOGO' })).rejects.toThrow('url: Give an https link to an image.');
    expect(cdnFetch).not.toHaveBeenCalled();
  });
});
