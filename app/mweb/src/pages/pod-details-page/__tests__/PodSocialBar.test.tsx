import '@testing-library/jest-dom/vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PodSocialBar from '../PodSocialBar';
import { TOGGLE_POD_LIKE } from '../queries';

vi.mock('../../../components/PodCommentsSheet', () => ({
  default: ({ open, onClose, onCountChange }: { open: boolean; onClose: () => void; onCountChange: (d: number) => void }) =>
    open ? (
      <>
        <button onClick={() => onCountChange(1)}>commented</button>
        <button onClick={() => onCountChange(-9)}>removed</button>
        <button onClick={onClose}>close</button>
      </>
    ) : null,
}));

const request = { query: TOGGLE_POD_LIKE, variables: { id: 'p1' } };
const setup = (mock: object, liked = false) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[{ request, ...mock }] as never}>
      <PodSocialBar podId="p1" initialLiked={liked} initialLikeCount={3} initialCommentCount={1} />
    </MockedProvider>,
  );
const like = () => screen.getByTestId('pod-like-btn');

describe('PodSocialBar', () => {
  it('likes at once, then takes the count the server gives', async () => {
    setup({ result: { data: { togglePodLike: { __typename: 'Pod', id: 'p1', liked_by_me: true, like_count: 9 } } } });
    fireEvent.click(like());
    expect(like()).toHaveTextContent('4');
    await waitFor(() => expect(like()).toHaveTextContent('9'));
  });

  it.each([
    [false, '4'],
    [true, '2'],
  ])('puts the like back when the server refuses it (liked: %s)', async (liked, meanwhile) => {
    setup({ error: new Error('offline') }, liked);
    fireEvent.click(like());
    expect(like()).toHaveTextContent(meanwhile);
    await waitFor(() => expect(like()).toHaveTextContent('3'));
  });

  it('opens the comments and keeps its count in step, never below zero', () => {
    setup({ error: new Error('unused') });
    fireEvent.click(screen.getByTestId('pod-comment-btn'));
    fireEvent.click(screen.getByText('commented'));
    expect(screen.getByTestId('pod-comment-btn')).toHaveTextContent('2');
    fireEvent.click(screen.getByText('removed'));
    expect(screen.getByTestId('pod-comment-btn')).toHaveTextContent('0');
    fireEvent.click(screen.getByText('close'));
    expect(screen.queryByText('commented')).toBeNull();
  });
});
