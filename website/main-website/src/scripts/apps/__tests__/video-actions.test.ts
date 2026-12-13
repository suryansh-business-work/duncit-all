// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadVideo, loadCaptions, record } from '../video-actions';
import { Refusal, settle, stubApi } from './harness';

const URL = 'https://api.test/graphql';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('video actions', () => {
  it('asks for a video\'s subtitles by owner', async () => {
    const tracks = [{ language: 'en', cues: [{ start_ms: 0, end_ms: 900, text: 'Hi' }] }];
    const api = stubApi({ SiteVideoCaptions: { videoCaptions: tracks } });
    expect(await loadCaptions(URL, 'APP_PROMO', 'venue')).toEqual(tracks);
    expect(api.sent[0].variables).toEqual({ owner_kind: 'APP_PROMO', owner_id: 'venue' });
  });

  it('records a play, a watch and a share with the matching mutation', async () => {
    const api = stubApi({ SiteRecordTutorialPlay: { recordTutorialPlay: { count: 1 } }, SiteMarkTutorialWatched: { markTutorialWatched: { watched: true } }, SiteRecordTutorialShare: { recordTutorialShare: { count: 1 } } });
    record(URL, 'play', 't1');
    record(URL, 'watched', 't1');
    record(URL, 'share', 't1');
    await settle();
    expect(api.ops()).toEqual(['SiteRecordTutorialPlay', 'SiteMarkTutorialWatched', 'SiteRecordTutorialShare']);
    expect(api.sent.every((call) => call.variables.tutorial_id === 't1')).toBe(true);
  });

  it('logs a count that could not be recorded and goes on', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stubApi({ SiteRecordTutorialPlay: new Refusal('down') });
    record(URL, 'play', 't1');
    await settle();
    expect(warn).toHaveBeenCalledWith('tutorial count not recorded', 'play', expect.any(Error));
  });

  it('hands the file link to the browser to save under its name', async () => {
    stubApi({ SiteDownloadTutorial: { downloadTutorial: { url: 'https://cdn.test/v.mp4', file_name: 'v.mp4' } } });
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });
    await downloadVideo(URL, 't1');
    expect(clicked[0].href).toBe('https://cdn.test/v.mp4');
    expect(clicked[0].download).toBe('v.mp4');
    expect(document.querySelector('a')).toBeNull();
  });
});
