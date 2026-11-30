/**
 * Every upload operation hands its service who asked and from where, so the
 * Uploads portal can say who uploaded a file and "kaha" — a console host, the
 * MOBILE app, or an MCP client — and the media drawer's delete is attributed too.
 */
jest.mock('@observability/log', () => ({
  SERVER_ENV: 'production',
  logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } },
}));
jest.mock('../../upload.service', () => ({
  getImagekitAuth: jest.fn(),
  uploadBase64Image: jest.fn(),
  importRemoteImage: jest.fn(),
  importRemoteMedia: jest.fn(),
  pexelsSearch: jest.fn(),
  pexelsSearchVideos: jest.fn(),
}));
jest.mock('../../videoCompression', () => ({ startVideoCompression: jest.fn(), getVideoCompressionJob: jest.fn() }));
jest.mock('../../mediaLibrary.service', () => ({ mediaLibraryService: { remove: jest.fn() } }));
jest.mock('../../mediaOrganizer.service', () => ({ MEDIA_ORGANIZER_ROLES: ['SUPER_ADMIN'], mediaOrganizerService: {} }));

import type { GraphQLContext } from '@context';
import { getImagekitAuth, importRemoteImage, importRemoteMedia, uploadBase64Image } from '../../upload.service';
import { startVideoCompression } from '../../videoCompression';
import { mediaLibraryService } from '../../mediaLibrary.service';
import { uploadResolvers } from '../../upload.resolver';

const M = uploadResolvers.Mutation;
const signedIn = (roles: string[] = ['USER'], headers: Record<string, string> = {}): GraphQLContext =>
  ({ user: { id: 'u1', roles }, req: { headers } }) as unknown as GraphQLContext;
const mcp = (ctx: GraphQLContext): GraphQLContext => ({ ...ctx, client: { surface: 'API', app: 'mcp-tools' } });

describe('upload resolvers pass the attribution on', () => {
  it('fixes where a browser upload came from on its one-time pass', async () => {
    await M.getImagekitAuth({}, { folder: '/posts', surface: 'MWEB' }, signedIn(['USER'], { origin: 'https://mweb.duncit.com' }));
    expect(getImagekitAuth).toHaveBeenCalledWith('u1', '/production/users/u1/posts', 'MWEB', {
      origin: 'mweb.duncit.com',
      source: 'UPLOAD',
      surface: 'MWEB',
    });
  });

  it('files a native pick under the MOBILE app when no host is sent', async () => {
    await M.getImagekitAuth({}, { surface: 'MOBILE' }, signedIn());
    expect((getImagekitAuth as jest.Mock).mock.calls[0][3]).toEqual({ origin: 'MOBILE app', source: 'UPLOAD', surface: 'MOBILE' });
  });

  it('attributes a base64 upload and a compression to the caller', async () => {
    const ctx = signedIn(['USER'], { referer: 'https://admin.duncit.com/pods' });
    await M.uploadImageToImagekit({}, { fileBase64: 'eA==', fileName: 'a.png', surface: 'PORTALS' }, ctx);
    expect((uploadBase64Image as jest.Mock).mock.calls[0][0].meta).toEqual({
      userId: 'u1',
      surface: 'PORTALS',
      origin: 'admin.duncit.com',
      source: 'UPLOAD',
    });
    await M.startVideoCompression({}, { remote_url: 'https://ik.imagekit.io/a.mp4', surface: 'PORTALS' }, ctx);
    expect((startVideoCompression as jest.Mock).mock.calls[0][0].meta).toMatchObject({ userId: 'u1', origin: 'admin.duncit.com' });
  });

  it('records imports as IMPORT, and as MCP when an AI client asked', async () => {
    await M.importRemoteImageToImagekit({}, { remoteUrl: 'https://images.pexels.com/a.jpg', surface: 'PORTALS' }, signedIn());
    expect((importRemoteImage as jest.Mock).mock.calls[0][0].meta).toMatchObject({ source: 'IMPORT', surface: 'PORTALS' });
    await M.importRemoteMediaToImagekit({}, { remoteUrl: 'https://cdn.pixabay.com/v.mp4' }, mcp(signedIn()));
    expect((importRemoteMedia as jest.Mock).mock.calls[0][0].meta).toEqual({ userId: 'u1', surface: 'MCP', origin: 'mcp', source: 'MCP' });
  });

  it('attributes a media-drawer delete, which the Uploads seat may now make', async () => {
    (mediaLibraryService.remove as jest.Mock).mockResolvedValue(1);
    await M.deleteMediaFiles({}, { fileIds: ['f1'] }, signedIn(['UPLOADS_MANAGER'], { origin: 'https://uploads.duncit.com' }));
    expect(mediaLibraryService.remove).toHaveBeenCalledWith(['f1'], { id: 'u1', origin: 'uploads.duncit.com', surface: '' });
    expect(() => M.deleteMediaFiles({}, { fileIds: ['f1'] }, signedIn(['USER']))).toThrow('Access Denied');
  });
});
