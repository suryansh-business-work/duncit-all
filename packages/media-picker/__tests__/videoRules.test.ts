import { describe, expect, it } from 'vitest';
import { doneLabel, pickNoun } from '../src/MediaPickerDialog/doneLabel';
import { dropHints } from '../src/DeviceUploadTab/deviceHints';
import { fallbackT as t } from '../src/i18n/useTranslation';
import { validateFile } from '../src/utils';
import { videoRuleProblem, withVideoRules } from '../src/videoRules';

const file = (name: string, type: string) => new File(['x'], name, { type });
const POLICY = { allowImage: false, allowVideo: true, allowDocuments: false };

describe('what the finishing button calls the pick', () => {
  it('names the file that was chosen', () => {
    expect(pickNoun(file('a.mp4', 'video/mp4'), false)).toBe('video');
    expect(pickNoun(file('a.png', 'image/png'), true)).toBe('image');
    expect(pickNoun(file('a.pdf', 'application/pdf'), false)).toBe('document');
  });

  it('asks for a video in a picker that takes nothing else, before one is chosen', () => {
    expect(pickNoun(null, true)).toBe('video');
    expect(pickNoun(null, false)).toBe('image');
  });

  it('never says "image" about a video', () => {
    expect(doneLabel(t, { count: 1, uploading: false, noun: 'video' })).toBe('Use this video');
    expect(doneLabel(t, { count: 1, uploading: false, noun: 'image' })).toBe('Use this image');
    expect(doneLabel(t, { count: 1, uploading: false, noun: 'document' })).toBe('Upload document');
    expect(doneLabel(t, { count: 3, uploading: false, noun: 'video' })).toBe('Use these 3');
    expect(doneLabel(t, { count: 1, uploading: true, noun: 'video' })).toBe('Uploading…');
  });
});

describe('withVideoRules', () => {
  it('only ever narrows Upload Settings', () => {
    const caps = { maxVideoMb: 50, allowedVideoFormats: ['mp4', 'mov'] };
    expect(withVideoRules(caps, { maxMb: 200, formats: ['mp4', 'webm'] })).toMatchObject({ maxVideoMb: 50, allowedVideoFormats: ['mp4'] });
    expect(withVideoRules(caps, { maxMb: 10 })).toMatchObject({ maxVideoMb: 10, allowedVideoFormats: ['mp4', 'mov'] });
    expect(withVideoRules(caps, undefined)).toBe(caps);
    expect(withVideoRules({}, { maxMb: 10, formats: ['mp4'] })).toMatchObject({ maxVideoMb: 10, allowedVideoFormats: ['mp4'] });
    expect(withVideoRules({}, {})).toMatchObject({ maxVideoMb: undefined, allowedVideoFormats: undefined });
  });

  it('is what the picked file is judged by', () => {
    const caps = withVideoRules({ maxVideoMb: 50, allowedVideoFormats: ['mp4', 'mov'] }, { formats: ['mp4'] });
    expect(validateFile(file('a.mov', 'video/quicktime'), POLICY, caps)).toContain('format not allowed');
    expect(validateFile(file('a.mp4', 'video/mp4'), POLICY, caps)).toBeNull();
  });
});

describe('videoRuleProblem', () => {
  const portrait = { width: 1080, height: 1920, duration: 45 };
  const rules = { minSeconds: 30, maxSeconds: 60, vertical: true };

  it('passes a video inside every limit, and judges nothing before its metadata is in', () => {
    expect(videoRuleProblem(portrait, rules, t)).toBeNull();
    expect(videoRuleProblem(null, rules, t)).toBeNull();
    expect(videoRuleProblem(portrait, undefined, t)).toBeNull();
    expect(videoRuleProblem({ width: 1080, height: 1920 }, rules, t)).toBeNull();
  });

  it('says what is wrong, with the numbers', () => {
    expect(videoRuleProblem({ ...portrait, duration: 12 }, rules, t)).toBe('The video is 12 seconds long. It must be at least 30 seconds.');
    expect(videoRuleProblem({ ...portrait, duration: 61 }, rules, t)).toBe('The video is 61 seconds long. It can be at most 60 seconds.');
    expect(videoRuleProblem({ width: 1920, height: 1080, duration: 45 }, rules, t)).toContain('vertical');
    expect(videoRuleProblem({ width: 800, height: 800, duration: 45 }, rules, t)).toContain('vertical');
  });
});

describe('the drop hint', () => {
  it('states the picker\'s own limits and not where the file is kept', () => {
    const { hint } = dropHints('video/*', null, t, { maxMb: 20, formats: ['mp4', 'webm'] });
    expect(hint).toBe('MP4, WEBM · max 20 MB');
    expect(dropHints('video/*', null, t).hint).toContain('ImageKit');
    expect(dropHints('video/*', null, t, {}).hint).toContain('max 100 MB');
  });
});
