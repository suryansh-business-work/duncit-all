/**
 * Deleting a test case deletes the pictures and videos uploaded to it: each
 * file leaves its store through the Uploads service (so the Uploads log names
 * the case and the person), unless another case still shows the same file or
 * the link was never an upload. One file that cannot be removed does not stop
 * the others, and is logged.
 */
jest.mock('@utils/mongoTransaction', () => ({ ...jest.requireActual('@utils/mongoTransaction'), withTransaction: (fn: (s: undefined) => unknown) => fn(undefined) }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.model', () => ({ MediaFileModel: { findOne: jest.fn() } }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.service', () => ({ uploadedFileService: { remove: jest.fn() } }));
jest.mock('../../manualTest.model', () => ({
  ManualTestCaseModel: { exists: jest.fn(), findOneAndDelete: jest.fn() },
  ManualTestColumnModel: {},
  ManualTestCommentModel: { deleteMany: jest.fn() },
}));

import { logs } from '@observability/log';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { uploadedFileService } from '@modules/platform/uploadedFile/uploadedFile.service';
import { ManualTestCaseModel, ManualTestCommentModel } from '../../manualTest.model';
import { removeCaseFiles } from '../../manualTestCase.files';
import { manualTestCaseService } from '../../manualTestCase.service';

const IMAGE = 'https://server.duncit.com/media/a1-login-error.jpg';
const VIDEO = 'https://server.duncit.com/media/b2-checkout.mp4';
const OUTSIDE = 'https://example.com/screenshot.png';
const CASE_ID = '6b2a55b7a00aa97f6b16fb3d';
const WHO = { actorId: 'user-1', origin: 'https://tests.duncit.com', surface: 'tests' };

const exists = ManualTestCaseModel.exists as jest.Mock;
const findOneAndDelete = ManualTestCaseModel.findOneAndDelete as jest.Mock;
const deleteComments = ManualTestCommentModel.deleteMany as jest.Mock;
const findFile = MediaFileModel.findOne as jest.Mock;
const removeFile = uploadedFileService.remove as jest.Mock;

const query = (value: unknown) => ({ select: () => ({ lean: () => Promise.resolve(value) }) });
/** Upload records by URL; a URL left out was never uploaded. */
const uploads = (records: Record<string, string>) =>
  findFile.mockImplementation((filter: { url: string }) => query(records[filter.url] ? { _id: records[filter.url] } : null));

let logError: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  exists.mockResolvedValue(null);
  removeFile.mockResolvedValue({});
  deleteComments.mockResolvedValue({ deletedCount: 0 });
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
});

afterEach(() => logError.mockRestore());

describe('removeCaseFiles', () => {
  it('removes every uploaded file once, naming the case and the person', async () => {
    uploads({ [IMAGE]: 'file-image', [VIDEO]: 'file-video' });

    await expect(removeCaseFiles('QA-2', [IMAGE, VIDEO, IMAGE], WHO)).resolves.toBe(2);

    expect(removeFile).toHaveBeenCalledTimes(2);
    expect(removeFile).toHaveBeenCalledWith('file-image', 'Attached to test case QA-2, which was deleted.', WHO);
    expect(removeFile).toHaveBeenCalledWith('file-video', 'Attached to test case QA-2, which was deleted.', WHO);
    expect(findFile).toHaveBeenCalledWith({ url: IMAGE, status: { $ne: 'DELETED' } });
  });

  it('keeps a file another case still shows', async () => {
    uploads({ [IMAGE]: 'file-image', [VIDEO]: 'file-video' });
    exists.mockImplementation((filter: { attachments: string }) => Promise.resolve(filter.attachments === IMAGE ? { _id: 'other' } : null));

    await expect(removeCaseFiles('QA-2', [IMAGE, VIDEO], WHO)).resolves.toBe(1);

    expect(removeFile).toHaveBeenCalledTimes(1);
    expect(removeFile).toHaveBeenCalledWith('file-video', expect.any(String), WHO);
  });

  it('leaves a link that was never uploaded, or is already deleted, alone', async () => {
    uploads({});

    await expect(removeCaseFiles('QA-3', [OUTSIDE], WHO)).resolves.toBe(0);

    expect(removeFile).not.toHaveBeenCalled();
  });

  it('does nothing for a case without files', async () => {
    await expect(removeCaseFiles('QA-4', [], WHO)).resolves.toBe(0);
    expect(findFile).not.toHaveBeenCalled();
  });

  it('logs a file that cannot be removed and still removes the rest', async () => {
    uploads({ [IMAGE]: 'file-image', [VIDEO]: 'file-video' });
    const failure = new Error('VPS unreachable');
    removeFile.mockImplementation((id: string) => (id === 'file-image' ? Promise.reject(failure) : Promise.resolve({})));

    await expect(removeCaseFiles('QA-5', [IMAGE, VIDEO], WHO)).resolves.toBe(1);

    expect(removeFile).toHaveBeenCalledWith('file-video', expect.any(String), WHO);
    expect(logError).toHaveBeenCalledWith('manualTest', 'deleteCaseFile', { key: 'QA-5', url: IMAGE, error: failure });
  });
});

describe('manualTestCaseService.remove', () => {
  it('deletes the case and its comments, then its files', async () => {
    findOneAndDelete.mockReturnValue(query({ key: 'QA-2', attachments: [IMAGE] }));
    uploads({ [IMAGE]: 'file-image' });

    await expect(manualTestCaseService.remove(CASE_ID, WHO)).resolves.toBe(true);

    expect(findOneAndDelete).toHaveBeenCalledWith({ _id: CASE_ID }, { session: undefined });
    expect(deleteComments).toHaveBeenCalledWith({ case_id: CASE_ID }, { session: undefined });
    expect(removeFile).toHaveBeenCalledWith('file-image', 'Attached to test case QA-2, which was deleted.', WHO);
  });

  it('copes with a case saved before attachments existed', async () => {
    findOneAndDelete.mockReturnValue(query({ key: 'QA-1' }));

    await expect(manualTestCaseService.remove(CASE_ID)).resolves.toBe(true);

    expect(findFile).not.toHaveBeenCalled();
  });

  it('refuses a case that does not exist and removes no file', async () => {
    findOneAndDelete.mockReturnValue(query(null));

    await expect(manualTestCaseService.remove(CASE_ID, WHO)).rejects.toThrow();

    expect(deleteComments).not.toHaveBeenCalled();
    expect(removeFile).not.toHaveBeenCalled();
  });
});
