/**
 * Support › Learnings › Settings: who may change it, what it refuses, and the
 * limits it puts on a video when a learning is saved.
 */
import { makeContext } from '@test/harness';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { mediaRoot } from '@modules/platform/upload/mediaFolders';
import { storageForFolder } from '@modules/platform/upload/folderStorage';
import { tutorialResolvers } from '../../tutorial.resolver';
import { tutorialService } from '../../tutorial.service';
import { tutorialSettingsService } from '../../tutorialSettings.service';
import type { TutorialInput } from '../../tutorial.validator';
import { VIDEO, changeSettings, newId, refusal, settingsInput, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const staff = () => makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] });
const member = () => makeContext({ id: newId(), roles: ['USER'] });

const input = (over: Partial<TutorialInput> = {}): TutorialInput => ({
  title: 'Join a pod',
  description: 'How to join',
  topic: 'joining',
  language: 'en',
  video_url: VIDEO,
  thumbnail_url: '',
  duration_sec: 60,
  status: 'DRAFT',
  sort_order: 0,
  ...over,
});

describe('reading and changing the settings', () => {
  it('starts with the defaults and keeps one document', async () => {
    const first = await tutorialSettingsService.get();
    expect(first).toMatchObject({
      video_storage: 'AUTO',
      max_video_mb: 100,
      effective_max_video_mb: 100,
      allow_share: true,
      allow_download: false,
      show_insights: true,
    });
    await changeSettings({ allow_download: true });
    expect(await tutorialSettingsService.get()).toMatchObject({ allow_download: true, max_video_mb: 100 });
  });

  it('caps the size at ImageKit\'s own ceiling when videos are kept there', async () => {
    expect(await changeSettings({ video_storage: 'IMAGEKIT', max_video_mb: 200 })).toMatchObject({ effective_max_video_mb: 20 });
    expect(await changeSettings({ video_storage: 'VPS', max_video_mb: 200 })).toMatchObject({ effective_max_video_mb: 200 });
  });

  it('is for Support only; members read just the switches', async () => {
    await expect(refusal(() => Query.tutorialSettings({}, {}, member()))).resolves.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    const body = { input: await settingsInput({ allow_save: false }) };
    await expect(refusal(() => Mutation.updateTutorialSettings({}, body, member()))).resolves.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(refusal(() => Query.tutorialOptions({}, {}, makeContext(null)))).resolves.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    expect(await Mutation.updateTutorialSettings({}, body, staff())).toMatchObject({ allow_save: false });
    expect(await Query.tutorialOptions({}, {}, member())).toMatchObject({ allow_save: false });
    expect(await Query.tutorialSettings({}, {}, staff())).toMatchObject({ allow_save: false });
  });

  it.each([
    ['a size over the upload ceiling', { max_video_mb: 301 }],
    ['a size of zero', { max_video_mb: 0 }],
    ['no format at all', { allowed_video_formats: [] }],
    ['an unknown format', { allowed_video_formats: ['exe'] }],
    ['a shortest length over the longest', { min_duration_sec: 120, max_duration_sec: 60 }],
    ['an unknown store', { video_storage: 'S3' }],
  ])('refuses %s and saves nothing', async (_name, over) => {
    const body = { input: await settingsInput(over as never) };
    expect((await refusal(() => Mutation.updateTutorialSettings({}, body, staff()))).extensions.code).toBe('BAD_USER_INPUT');
    expect(await tutorialSettingsService.get()).toMatchObject({ max_video_mb: 100, video_storage: 'AUTO' });
  });
});

describe('where uploads into the Learnings folder are kept', () => {
  it('follows the setting, and leaves every other folder alone', async () => {
    const folder = `${mediaRoot()}/support/tutorials`;
    expect(await storageForFolder(folder)).toBe('AUTO');
    await changeSettings({ video_storage: 'VPS' });
    expect(await storageForFolder(folder)).toBe('VPS');
    expect(await storageForFolder(`${folder}/thumbnails`)).toBeUndefined();
    expect(await storageForFolder('/somewhere/else')).toBeUndefined();
  });
});

describe('the limits on a saved learning', () => {
  beforeEach(async () => {
    await tutorial();
  });

  it('refuses a missing thumbnail or description only when Support asks for one', async () => {
    await expect(tutorialService.create(input({ description: '' }), newId())).resolves.toMatchObject({ title: 'Join a pod' });
    await changeSettings({ require_thumbnail: true, require_description: true });
    expect((await refusal(() => tutorialService.create(input(), newId()))).extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'thumbnail_url' });
    const withCover = input({ thumbnail_url: 'https://ik.imagekit.io/duncit/a.jpg', description: '' });
    expect((await refusal(() => tutorialService.create(withCover, newId()))).extensions.field).toBe('description');
  });

  it('holds the length between the two limits, and lets an unread length through', async () => {
    await changeSettings({ min_duration_sec: 30, max_duration_sec: 90 });
    expect((await refusal(() => tutorialService.create(input({ duration_sec: 29 }), newId()))).message).toContain('too short');
    expect((await refusal(() => tutorialService.create(input({ duration_sec: 91 }), newId()))).message).toContain('too long');
    await expect(tutorialService.create(input({ duration_sec: 0 }), newId())).resolves.toBeTruthy();
    await expect(tutorialService.create(input({ duration_sec: 90 }), newId())).resolves.toBeTruthy();
  });

  it('checks the format, the size and the shape of the uploaded file', async () => {
    await changeSettings({ allowed_video_formats: ['mp4'], max_video_mb: 10, require_vertical: true });
    const webm = input({ video_url: 'https://ik.imagekit.io/duncit/a.webm' });
    expect((await refusal(() => tutorialService.create(webm, newId()))).message).toContain('format not allowed');
    await MediaFileModel.create({ store: 'IMAGEKIT', url: VIDEO, file_id: 'f1', size_bytes: 11 * 1024 * 1024, width: 1080, height: 1920 });
    expect((await refusal(() => tutorialService.create(input({ video_url: `${VIDEO}?updatedAt=1` }), newId()))).message).toContain('too large');
    await MediaFileModel.updateOne({ url: VIDEO }, { $set: { size_bytes: 1024, width: 1920, height: 1080 } });
    expect((await refusal(() => tutorialService.create(input(), newId()))).message).toContain('vertical');
    await MediaFileModel.updateOne({ url: VIDEO }, { $set: { width: 1080, height: 1920 } });
    await expect(tutorialService.create(input(), newId())).resolves.toBeTruthy();
  });

  it('never re-judges a video already saved when only the words change', async () => {
    const created = await tutorialService.create(input({ duration_sec: 200 }), newId());
    await changeSettings({ max_duration_sec: 60 });
    await expect(tutorialService.update(created.id, input({ duration_sec: 200, title: 'New words' }))).resolves.toMatchObject({ title: 'New words' });
    const other = input({ duration_sec: 200, video_url: 'https://ik.imagekit.io/duncit/b.mp4' });
    expect((await refusal(() => tutorialService.update(created.id, other))).message).toContain('too long');
    expect((await refusal(() => tutorialService.update(newId(), input()))).extensions.code).toBe('NOT_FOUND');
  });
});
