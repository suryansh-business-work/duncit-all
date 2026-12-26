import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import WatchHeader from '../../../src/pages/watch/WatchHeader';
import type { StaffLearning } from '../../../src/lib/queries';
import { renderScreen, sentNamed, type SentOperation } from '../helpers/render';

vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/shell')>()),
  LearningEngagementBar: (await import('../helpers/fakeShell')).FakeLearningEngagementBar,
}));

const video = (over: Partial<StaffLearning> = {}) =>
  ({
    id: 'a',
    title: 'Making a call',
    description: 'Line one.\nLine two.',
    playlist: 'Calling basics',
    view_count: 2500,
    like_count: 40,
    comment_count: 6,
    ...over,
  }) as StaffLearning;

describe('WatchHeader', () => {
  it('names the video, where it is filed and how many saw it, leaving likes and comments to the action bar', () => {
    renderScreen(<WatchHeader video={video()} portalLabel="CRM" videoUrl="https://learning.test/watch/a" />, {});

    expect(screen.getByRole('heading', { level: 1, name: 'Making a call' })).toBeTruthy();
    expect(screen.getByText('CRM · Calling basics')).toBeTruthy();
    expect(screen.getByLabelText('2500 views').textContent).toBe('2.5K');
    expect(screen.queryByLabelText('40 likes')).toBeNull();
    expect(screen.queryByLabelText('6 comments')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit Making a call' })).toBeNull();
    expect(screen.getByTestId('engagement').getAttribute('data-share')).toBe('https://learning.test/watch/a');
    expect(screen.getByText(/Line one\./).textContent).toBe('Line one.\nLine two.');
  });

  it('gives a manager Edit beside the title', () => {
    renderScreen(<WatchHeader video={video()} portalLabel="CRM" videoUrl="https://learning.test/watch/a" editable />, {});

    expect(screen.getByRole('button', { name: 'Edit Making a call' })).toBeTruthy();
  });

  it.each([['a-hi', 'a-hi'], [undefined, 'a']])('opens Edit on the recording %s names, else on the video itself', async (editId, asked) => {
    const sent: SentOperation[] = [];
    renderScreen(<WatchHeader video={video()} portalLabel="CRM" videoUrl="https://learning.test/watch/a" editable editId={editId} />, { LearningVideo: { learningVideo: null } }, '/', sent);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Making a call' }));

    await waitFor(() => expect(sentNamed(sent, 'LearningVideo')[0]?.variables).toEqual({ tutorial_id: asked }));
  });

  it('leaves out the filing line and the description when there are none', () => {
    renderScreen(<WatchHeader video={video({ playlist: null, description: '' })} portalLabel="" videoUrl="https://learning.test/watch/a" />, {});

    expect(screen.getByRole('heading', { level: 1, name: 'Making a call' })).toBeTruthy();
    expect(screen.queryByText(/·/)).toBeNull();
    expect(screen.queryByText(/Line one/)).toBeNull();
  });
});
