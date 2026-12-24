/**
 * A deleted video takes its uploaded files along: the video, its cover, its
 * other-language recordings and its lower-quality copies. A file another video
 * still uses stays, and a link the Uploads store never held is left alone.
 */
const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { logs } from '@observability/log';
import { mediaLibraryService } from '@modules/platform/upload/mediaLibrary.service';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { writeUploadedFile } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { TutorialModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { tutorialFileLinks } from '../../learningFiles';
import { newId, tutorial } from './tutorial.helpers';

const { Mutation } = tutorialResolvers;
const BASE = 'https://ik.imagekit.io/duncit/production/support/tutorials';
const actor = () => makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] });

beforeEach(async () => {
  enqueue.mockReset().mockResolvedValue({});
  await enableSupport();
});
afterEach(() => jest.restoreAllMocks());

/** A file the Uploads store holds, under this link. */
async function stored(url: string, fileId = new Types.ObjectId().toString()) {
  await writeUploadedFile({ store: 'IMAGEKIT', url, fileId, fileName: url.split('/').pop() ?? 'file', folder: '/production/support/tutorials', sizeBytes: 100, meta: { userId: 'u1' } });
  return fileId;
}
const statusOf = async (url: string) => (await MediaFileModel.findOne({ url }).lean())?.status;

/** A video with a cover, a Hindi recording and a 360p copy, and the file behind each. */
async function withFiles() {
  const links = { video: `${BASE}/v.mp4`, cover: `${BASE}/v.jpg`, hindi: `${BASE}/v-hi.mp4`, small: `${BASE}/v-360.mp4` };
  for (const link of Object.values(links)) await stored(link);
  const { id } = await tutorial({
    video_url: links.video,
    thumbnail_url: links.cover,
    audio_versions: [{ language: 'hi', video_url: links.hindi, duration_sec: 60 }],
    renditions: [{ label: '360p', height: 360, url: links.small, size_bytes: 100 }],
  });
  return { id, links };
}

describe('deleteTutorial: its files', () => {
  it('removes the video, the cover, the other language and the lower quality, under the person who deleted it', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    const { id, links } = await withFiles();
    const ctx = actor();
    expect(await Mutation.deleteTutorial({}, { tutorial_id: id }, ctx)).toBe(true);
    expect(await TutorialModel.findById(id)).toBeNull();
    expect(removeOne).toHaveBeenCalledTimes(4);
    for (const link of Object.values(links)) {
      const file = await MediaFileModel.findOne({ url: link }).lean();
      expect(file).toMatchObject({ status: 'DELETED', deleted_by_id: ctx.user?.id });
      expect(file?.delete_reason).toBe('Used by the learning video “Join a pod”, which was deleted.');
    }
  });

  it('keeps a file another video still shows, and removes it with the last one', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    const cover = `${BASE}/shared.jpg`;
    await stored(cover);
    const first = await tutorial({ title: 'First', thumbnail_url: cover });
    const second = await tutorial({ title: 'Second', video_url: `${BASE}/second.mp4`, thumbnail_url: cover });
    await Mutation.deleteTutorial({}, { tutorial_id: first.id }, actor());
    expect(await statusOf(cover)).toBe('ACTIVE');
    expect(removeOne).not.toHaveBeenCalled();
    await Mutation.deleteTutorial({}, { tutorial_id: second.id }, actor());
    expect(await statusOf(cover)).toBe('DELETED');
    expect(removeOne).toHaveBeenCalledTimes(1);
  });

  it('keeps a file another video shows as its quality or its other language', async () => {
    jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    const file = `${BASE}/both.mp4`;
    await stored(file);
    const owner = await tutorial({ title: 'Owner', thumbnail_url: file });
    await tutorial({ title: 'Other', video_url: `${BASE}/other.mp4`, renditions: [{ label: '360p', height: 360, url: file, size_bytes: 1 }] });
    await Mutation.deleteTutorial({}, { tutorial_id: owner.id }, actor());
    expect(await statusOf(file)).toBe('ACTIVE');
  });

  it('finds the file of a link that carries a query, and leaves a link the store never held alone', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    await stored(`${BASE}/queried.mp4`);
    const { id } = await tutorial({ video_url: `${BASE}/queried.mp4?updatedAt=1700000000`, thumbnail_url: 'https://elsewhere.example.com/cover.jpg' });
    expect(await Mutation.deleteTutorial({}, { tutorial_id: id }, actor())).toBe(true);
    expect(await statusOf(`${BASE}/queried.mp4`)).toBe('DELETED');
    expect(removeOne).toHaveBeenCalledTimes(1);
  });

  it('does not touch a file that was deleted already', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    await stored(`${BASE}/gone.mp4`);
    await MediaFileModel.updateOne({ url: `${BASE}/gone.mp4` }, { $set: { status: 'DELETED', delete_reason: 'first' } });
    const { id } = await tutorial({ video_url: `${BASE}/gone.mp4` });
    await Mutation.deleteTutorial({}, { tutorial_id: id }, actor());
    expect(removeOne).not.toHaveBeenCalled();
    expect((await MediaFileModel.findOne({ url: `${BASE}/gone.mp4` }).lean())?.delete_reason).toBe('first');
  });

  it('still deletes the video, logs the file it could not remove and removes the others', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockRejectedValueOnce(new Error('ImageKit is down')).mockResolvedValue('DELETED');
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const { id, links } = await withFiles();
    expect(await Mutation.deleteTutorial({}, { tutorial_id: id }, actor())).toBe(true);
    expect(await TutorialModel.findById(id)).toBeNull();
    expect(removeOne).toHaveBeenCalledTimes(4);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('tutorial', 'deleteTutorialFile', expect.objectContaining({ tutorial_id: id, link: links.video }));
    const states = await Promise.all(Object.values(links).map(statusOf));
    expect(states.filter((state) => state === 'DELETED')).toHaveLength(3);
    expect(states.filter((state) => state === 'ACTIVE')).toHaveLength(1);
  });

  it('answers false for a video that is already gone, removing nothing', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    expect(await Mutation.deleteTutorial({}, { tutorial_id: newId() }, actor())).toBe(false);
    expect(removeOne).not.toHaveBeenCalled();
  });
});

describe('tutorialFileLinks', () => {
  it('lists each link once, without the empty ones', () => {
    expect(
      tutorialFileLinks({
        video_url: `${BASE}/v.mp4`,
        thumbnail_url: '',
        audio_versions: [
          { language: 'hi', video_url: `${BASE}/v-hi.mp4`, duration_sec: 1 },
          { language: 'hi', video_url: `${BASE}/v.mp4`, duration_sec: 1 },
        ],
        renditions: [{ label: '360p', height: 360, url: `${BASE}/v-360.mp4`, size_bytes: 0 }],
      })
    ).toEqual([`${BASE}/v.mp4`, `${BASE}/v-hi.mp4`, `${BASE}/v-360.mp4`]);
  });

  it('reads a video written before audio versions and qualities existed', () => {
    expect(tutorialFileLinks({ video_url: `${BASE}/v.mp4`, thumbnail_url: `${BASE}/v.jpg` })).toEqual([`${BASE}/v.mp4`, `${BASE}/v.jpg`]);
  });
});
