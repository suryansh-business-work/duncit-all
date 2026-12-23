import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import type { DeleteAttribution } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { uploadedFileService } from '@modules/platform/uploadedFile/uploadedFile.service';
import { ManualTestCaseModel } from './manualTest.model';

/**
 * A deleted case takes the pictures and videos uploaded to it along: each file
 * leaves its store (VPS or ImageKit) and its Uploads record is marked deleted
 * with the case key as the reason, under the person who deleted the case.
 * The same bytes are stored once, so a file another case still shows stays.
 * A link the Uploads store never held (an outside URL) is left alone.
 * Runs after the case is gone; a file that cannot be removed is logged and the
 * rest still go.
 */
export async function removeCaseFiles(key: string, urls: readonly string[], who: DeleteAttribution): Promise<number> {
  const removed = await inSequence<string, number>([...new Set(urls)], async (url) => {
    try {
      if (await ManualTestCaseModel.exists({ attachments: url })) return 0;
      const file = await MediaFileModel.findOne({ url, status: { $ne: 'DELETED' } }).select('_id').lean();
      if (!file) return 0;
      await uploadedFileService.remove(String(file._id), `Attached to test case ${key}, which was deleted.`, who);
      return 1;
    } catch (error) {
      logs.server.error('manualTest', 'deleteCaseFile', { key, url, error });
      return 0;
    }
  });
  return removed.reduce((sum, item) => sum + item, 0);
}
