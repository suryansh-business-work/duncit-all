import { rowInLanguage } from '@duncit/shell';
import { describe, expect, it } from 'vitest';
import { LEARNING_PLAYER_MOCK, learningPlayerDemo } from '../src/demos/shell/LearningPlayerDemo';

/** The Learning player demo the Tech portal's Package Documentation runs. */

const [first, second] = LEARNING_PLAYER_MOCK.rows;

describe('learning-player demo', () => {
  it('shows the first video in Hindi with its own title and description, as its note says', () => {
    const hindi = rowInLanguage(first, 'hi');

    expect(hindi.title).toBe('CRM se lead ko call karna');
    expect(hindi.description).toBe('Lead dhundho, call lagao aur jo baat hui use log karo.');
    expect(hindi.id).toBe(first.id);
    expect(learningPlayerDemo.note).toContain('rowInLanguage');
  });

  it('keeps a video with no Hindi recording in English', () => {
    expect(rowInLanguage(second, 'hi')).toBe(second);
  });
});
