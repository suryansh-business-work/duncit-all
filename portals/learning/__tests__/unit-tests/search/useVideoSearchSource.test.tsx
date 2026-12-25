/** The videos the header search asks Learning for, as result rows. */
import { beforeEach, describe, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import type { SearchExtraSource } from '@duncit/shell';
import { LANGUAGE_STORAGE_KEY } from '../../../src/lib/useLearningLanguage';
import { useVideoSearchSource } from '../../../src/search/useVideoSearchSource';
import { renderScreen, sentNamed, type SentOperation } from '../helpers/render';

let source: SearchExtraSource;
function Probe() {
  source = useVideoSearchSource();
  return null;
}

const video = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Tutorial',
  id,
  title: `Video ${id}`,
  thumbnail_url: `https://img.test/${id}.jpg`,
  duration_sec: 65,
  playlist: 'Calling basics',
  portal: 'crm',
  ...over,
});

const answer = (rows: unknown[]) => ({ LearningVideoSearch: { staffLearnings: { __typename: 'TutorialPage', rows } } });

beforeEach(() => localStorage.clear());

describe('useVideoSearchSource', () => {
  it('asks for the words in the chosen language and lists each video with its playlist, length and address', async () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'hi');
    const sent: SentOperation[] = [];
    renderScreen(<Probe />, answer([video('a'), video('b', { playlist: null, thumbnail_url: null }), video('c', { playlist: null, portal: null })]), '/', sent);

    const rows = await act(() => source.search('call'));

    expect(sentNamed(sent, 'LearningVideoSearch')[0].variables).toEqual({ search: 'call', language: 'hi' });
    expect(rows).toEqual([
      { id: 'a', title: 'Video a', subtitle: 'Calling basics', thumbnailUrl: 'https://img.test/a.jpg', meta: expect.stringContaining('1'), path: '/watch/a' },
      { id: 'b', title: 'Video b', subtitle: 'CRM', thumbnailUrl: null, meta: expect.any(String), path: '/watch/b' },
      { id: 'c', title: 'Video c', subtitle: null, thumbnailUrl: 'https://img.test/c.jpg', meta: expect.any(String), path: '/watch/c' },
    ]);
    expect(source.heading).toBe('Videos');
    expect(source.failedMessage).toBe("We couldn't search the videos.");
  });

  it('fails when the server does, so the search can say so', async () => {
    renderScreen(<Probe />, { LearningVideoSearch: new Error('nope') });

    await expect(source.search('call')).rejects.toThrow('nope');
  });

  it('lists nothing when the answer carries no data', async () => {
    renderScreen(<Probe />, { LearningVideoSearch: (() => null) as unknown as () => Record<string, unknown> });

    expect(await act(() => source.search('call'))).toEqual([]);
  });

  it('lists nothing when nothing matches', async () => {
    renderScreen(<Probe />, answer([]));

    expect(await act(() => source.search('call'))).toEqual([]);
  });
});
