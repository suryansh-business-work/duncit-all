import { makeContext } from '@test/harness';
import { reelResolvers } from '../../reel.resolver';
import { requestCloudExport } from '../../reel.export.cloud';
import { reelExportService } from '../../reel.export.service';

jest.mock('../../reel.service', () => ({ reelService: {} }));
jest.mock('../../reel.layout', () => ({ reelLayoutService: {} }));
jest.mock('../../reel.export.cloud', () => ({ requestCloudExport: jest.fn() }));
jest.mock('../../reel.export.service', () => ({
  reelExportService: {
    list: jest.fn(),
    get: jest.fn(),
    startBrowser: jest.fn(),
    prepareUpload: jest.fn(),
    complete: jest.fn(),
    fail: jest.fn(),
    cancel: jest.fn(),
    remove: jest.fn(),
  },
}));

const exportsService = reelExportService as jest.Mocked<typeof reelExportService>;
const mockRequest = requestCloudExport as jest.Mock;
const { Query, Mutation } = reelResolvers;

const editor = makeContext({ id: 'user-9', email: 'editor@duncit.com', roles: ['MARKETING_EDITOR'] });
const ACTOR = { id: 'user-9', email: 'editor@duncit.com' };
const START = { project_id: 'p1', container: 'mp4', width: 1080, height: 1920, fps: 30, duration_ms: 10_000 };

const CALLS: Array<[string, (ctx: ReturnType<typeof makeContext>) => unknown]> = [
  ['reelExports', (ctx) => Query.reelExports(null, { project_id: 'p1' }, ctx)],
  ['reelExport', (ctx) => Query.reelExport(null, { id: 'e1' }, ctx)],
  ['requestReelExport', (ctx) => Mutation.requestReelExport(null, { project_id: 'p1' }, ctx)],
  ['cancelReelExport', (ctx) => Mutation.cancelReelExport(null, { id: 'e1' }, ctx)],
  ['deleteReelExport', (ctx) => Mutation.deleteReelExport(null, { id: 'e1' }, ctx)],
  ['startReelExport', (ctx) => Mutation.startReelExport(null, { input: START }, ctx)],
  ['prepareReelExportUpload', (ctx) => Mutation.prepareReelExportUpload(null, { id: 'e1', size_bytes: 10 }, ctx)],
  ['completeReelExport', (ctx) => Mutation.completeReelExport(null, { id: 'e1' }, ctx)],
  ['failReelExport', (ctx) => Mutation.failReelExport(null, { id: 'e1', error: 'x' }, ctx)],
];

beforeEach(() => jest.clearAllMocks());

describe('reel export resolvers — who may call them', () => {
  it.each(CALLS)('%s refuses a signed-out caller', (_name, call) => {
    expect(() => call(makeContext())).toThrow();
  });

  it.each(CALLS)('%s refuses a role outside the Marketing and AI consoles', (_name, call) => {
    expect(() => call(makeContext({ roles: ['FINANCE_MANAGER'] }))).toThrow('Access Denied');
  });

  it.each(['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'AI_MANAGER'])('lets a %s list exports', (role) => {
    Query.reelExports(null, { project_id: 'p1' }, makeContext({ roles: [role] }));
    expect(exportsService.list).toHaveBeenCalledWith('p1');
  });
});

describe('reel export resolvers — what they hand the service', () => {
  it('reads one export by its id', () => {
    Query.reelExport(null, { id: 'e1' }, editor);
    expect(exportsService.get).toHaveBeenCalledWith('e1');
  });

  it('asks for a cloud render in the operator’s name, passing the options through', () => {
    Mutation.requestReelExport(null, { project_id: 'p1', input: { muted: true, scale: 0.5 } }, editor);
    expect(mockRequest).toHaveBeenCalledWith('p1', { muted: true, scale: 0.5 }, ACTOR);
  });

  it('keeps the browser’s export record in the operator’s name', () => {
    Mutation.startReelExport(null, { input: START }, editor);
    Mutation.prepareReelExportUpload(null, { id: 'e1', size_bytes: 2048 }, editor);
    Mutation.completeReelExport(null, { id: 'e1' }, editor);
    Mutation.failReelExport(null, { id: 'e1', error: 'Encoder crashed' }, editor);
    expect(exportsService.startBrowser).toHaveBeenCalledWith(START, ACTOR);
    expect(exportsService.prepareUpload).toHaveBeenCalledWith('e1', 2048, ACTOR);
    expect(exportsService.complete).toHaveBeenCalledWith('e1');
    expect(exportsService.fail).toHaveBeenCalledWith('e1', 'Encoder crashed');
  });

  it('cancels and deletes the export it is told to', () => {
    Mutation.cancelReelExport(null, { id: 'e1' }, editor);
    Mutation.deleteReelExport(null, { id: 'e2' }, editor);
    expect(exportsService.cancel).toHaveBeenCalledWith('e1');
    expect(exportsService.remove).toHaveBeenCalledWith('e2');
  });
});
