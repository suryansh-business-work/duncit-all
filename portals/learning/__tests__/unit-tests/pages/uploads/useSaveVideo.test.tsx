import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { LEARNING_PORTAL_LOGGER } from '../../../../src/lib/learning';
import { useSaveVideo } from '../../../../src/pages/uploads/upload-dialog/useSaveVideo';
import { toVideoInput, type VideoFormOutput } from '../../../../src/pages/uploads/upload-dialog/video.types';
import { videoRow } from '../../helpers/uploadsKit';

const h = vi.hoisted(() => ({ mutate: vi.fn(), notifySuccess: vi.fn(), notifyError: vi.fn() }));

vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), useApolloClient: () => ({ mutate: h.mutate }) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: h.notifySuccess, notifyError: h.notifyError }));

const VALUES: VideoFormOutput = {
  title: 'CRM basics',
  description: 'Start here',
  portal: 'crm',
  playlist: 'Basics',
  sort_order: 2,
  language: 'hi',
  pair_key: 'CRM-001',
  status: 'PUBLISHED',
  video_url: 'https://cdn.test/a.mp4',
  thumbnail_url: 'https://cdn.test/a.jpg',
  duration_sec: 125,
  size_bytes: 4096,
  chapters: [{ start_sec: 0, title: 'Intro' }],
};
const CAPTIONS = { fileName: 'hi.vtt', cues: [{ start_ms: 0, end_ms: 1000, text: 'Namaste' }] };
const names = () => h.mutate.mock.calls.map(([options]) => (options as { mutation: { definitions: { name: { value: string } }[] } }).mutation.definitions[0].name.value);
const onSaved = vi.fn();

const run = async (options: Parameters<typeof useSaveVideo>[0], captions: typeof CAPTIONS | null = null) => {
  const hook = renderHook(() => useSaveVideo(options));
  let saved = false;
  await act(async () => {
    saved = await hook.result.current.save(VALUES, captions);
  });
  return { ...hook, saved };
};

beforeEach(() => {
  vi.clearAllMocks();
  h.mutate.mockImplementation(async (options: { mutation: { definitions: { name: { value: string } }[] } }) =>
    options.mutation.definitions[0].name.value === 'LearningVideoCreate' ? { data: { createTutorial: { id: 'new-1' } } } : { data: {} },
  );
  vi.spyOn(LEARNING_PORTAL_LOGGER, 'warn').mockImplementation(() => undefined);
});

describe('the video sent to the server', () => {
  it('is staff training in the staff-training topic, with every field of the form', () => {
    expect(toVideoInput(VALUES)).toEqual({
      title: 'CRM basics',
      description: 'Start here',
      topic: 'staff-training',
      audience: 'STAFF',
      language: 'hi',
      status: 'PUBLISHED',
      video_url: 'https://cdn.test/a.mp4',
      thumbnail_url: 'https://cdn.test/a.jpg',
      duration_sec: 125,
      size_bytes: 4096,
      sort_order: 2,
      portal: 'crm',
      playlist: 'Basics',
      pair_key: 'CRM-001',
      chapters: [{ start_sec: 0, title: 'Intro' }],
    });
  });
});

describe('adding a video', () => {
  it('creates it, says so and tells the page', async () => {
    const { saved, result } = await run({ onSaved });
    expect(saved).toBe(true);
    expect(names()).toEqual(['LearningVideoCreate']);
    expect(h.mutate.mock.calls[0][0].variables).toEqual({ input: toVideoInput(VALUES) });
    expect(h.notifySuccess).toHaveBeenCalledWith('Video added');
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    expect(result.current.saving).toBe(false);
  });

  it('saves the captions for the language chosen on the new video', async () => {
    await run({ onSaved }, CAPTIONS);
    expect(names()).toEqual(['LearningVideoCreate', 'LearningCaptionsSave']);
    expect(h.mutate.mock.calls[1][0].variables).toEqual({ owner_id: 'new-1', language: 'hi', cues: CAPTIONS.cues });
  });

  it('says the video was saved but its captions were not, when only the captions fail', async () => {
    h.mutate.mockImplementation(async (options: { mutation: { definitions: { name: { value: string } }[] } }) => {
      const name = options.mutation.definitions[0].name.value;
      if (name === 'LearningCaptionsSave') throw new Error('captions down');
      return { data: { createTutorial: { id: 'new-1' } } };
    });
    const { saved } = await run({ onSaved }, CAPTIONS);
    expect(saved).toBe(true);
    expect(h.notifyError).toHaveBeenCalledWith('The video was saved, but its captions were not. Open Edit and add them again.');
    expect(h.notifySuccess).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open with a sentence when the server refuses the video', async () => {
    h.mutate.mockRejectedValue(new Error('boom'));
    const { saved, result } = await run({ onSaved }, CAPTIONS);
    expect(saved).toBe(false);
    expect(result.current.error).toBe("We couldn't save the video.");
    expect(onSaved).not.toHaveBeenCalled();
    expect(names()).toEqual(['LearningVideoCreate']);
  });

  it('shows what the server says about a video it refuses for a reason, and forgets it on reset', async () => {
    h.mutate.mockRejectedValue(Object.assign(new Error('x'), { errors: [{ message: 'The video is too long', extensions: { code: 'BAD_USER_INPUT' } }] }));
    const { result } = await run({});
    expect(result.current.error).toBe('The video is too long');
    act(() => result.current.reset());
    expect(result.current.error).toBeNull();
  });

  it('treats an empty answer to the create as a failure', async () => {
    h.mutate.mockResolvedValue({ data: undefined });
    const { saved, result } = await run({ onSaved });
    expect(saved).toBe(false);
    expect(result.current.error).toBe("We couldn't save the video.");
  });
});

describe('editing a video', () => {
  it('updates that video instead of creating one', async () => {
    const { saved } = await run({ video: videoRow('v9'), onSaved }, CAPTIONS);
    expect(saved).toBe(true);
    expect(names()).toEqual(['LearningVideoUpdate', 'LearningCaptionsSave']);
    expect(h.mutate.mock.calls[0][0].variables).toEqual({ tutorial_id: 'v9', input: toVideoInput(VALUES) });
    expect(h.mutate.mock.calls[1][0].variables.owner_id).toBe('v9');
    expect(h.notifySuccess).toHaveBeenCalledWith('Video updated');
  });
});
