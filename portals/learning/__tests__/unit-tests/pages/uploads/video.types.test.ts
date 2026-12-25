import { describe, expect, it } from 'vitest';
import { blankVideoValues, toVideoInput, toVideoValues } from '../../../../src/pages/uploads/upload-dialog/video.types';
import { videoRow } from '../../helpers/uploadsKit';

describe('the values a new video starts from', () => {
  it('are empty, English, a draft, first in order', () => {
    expect(blankVideoValues()).toEqual({
      title: '',
      description: '',
      portal: '',
      playlist: '',
      sort_order: 0,
      language: 'en',
      pair_key: '',
      status: 'DRAFT',
      video_url: '',
      thumbnail_url: '',
      duration_sec: 0,
      size_bytes: 0,
      chapters: [],
      pair_with: '',
    });
  });

  it('take the console and playlist of the page that opened the dialog', () => {
    expect(blankVideoValues({ portal: 'finance', playlist: 'Close' })).toMatchObject({ portal: 'finance', playlist: 'Close' });
    expect(blankVideoValues({ portal: 'finance' })).toMatchObject({ portal: 'finance', playlist: '' });
  });
});

describe('the values an existing video starts from', () => {
  it('copy every field, and the chapters without any server-only fields', () => {
    const row = videoRow('v1', {
      chapters: [{ start_sec: 5, title: 'Intro', ...{ __typename: 'Chapter' } }] });
    expect(toVideoValues(row)).toEqual({
      title: 'Video v1',
      description: 'About it',
      portal: 'crm',
      playlist: 'Basics',
      sort_order: 1,
      language: 'en',
      pair_key: 'CRM-v1',
      status: 'DRAFT',
      video_url: 'https://cdn.test/v1.mp4',
      thumbnail_url: 'https://cdn.test/v1.jpg',
      duration_sec: 125,
      size_bytes: 5 * 1024 * 1024,
      chapters: [{ start_sec: 5, title: 'Intro' }],
      pair_with: '',
    });
  });

  it('turn what the video does not have into empty fields', () => {
    const values = toVideoValues(videoRow('v2', { description: null, portal: null, playlist: null, pair_key: null, thumbnail_url: null, size_bytes: null }));
    expect(values).toMatchObject({ description: '', portal: '', playlist: '', pair_key: '', thumbnail_url: '', size_bytes: 0 });
  });
});

describe('the other-language pick', () => {
  it('is sent only when a video was picked', () => {
    const values = toVideoValues(videoRow('v1'));

    expect(toVideoInput(values)).not.toHaveProperty('pair_with');
    expect(toVideoInput({ ...values, pair_with: 'h2' })).toMatchObject({ pair_with: 'h2' });
  });
});
