import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import ProfileFollowRequest from '../ProfileFollowRequest';
import { fallbackT } from '../../../i18n/fallback';
import { ANSWER_FOLLOW_REQUEST, REJECT_FOLLOW_REQUEST } from '../../hosts-venues-page/queries';

const h = vi.hoisted(() => ({ useMutation: vi.fn(), error: vi.fn() }));
vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useMutation: h.useMutation }));
vi.mock('@duncit/logs', () => ({
  logs: { mWeb: {} },
  fireAndForget: (promise: Promise<unknown>) => promise.catch(h.error),
}));

const accept = vi.fn();
const reject = vi.fn();
const onChanged = vi.fn();

const mount = () => {
  render(<ProfileFollowRequest requestId="req1" onChanged={onChanged} />);
};
const button = (name: string) => screen.getByRole('button', { name: fallbackT(name) });

beforeEach(() => {
  accept.mockReset().mockResolvedValue({});
  reject.mockReset().mockResolvedValue({});
  onChanged.mockReset().mockResolvedValue(undefined);
  h.error.mockReset();
  h.useMutation.mockImplementation((doc: unknown) => [
    new Map<unknown, unknown>([
      [ANSWER_FOLLOW_REQUEST, accept],
      [REJECT_FOLLOW_REQUEST, reject],
    ]).get(doc),
  ]);
});

describe('ProfileFollowRequest', () => {
  it('says who is asking what, and accepts that very request', async () => {
    mount();
    expect(screen.getByTestId('profile-follow-actions-inbound')).toHaveTextContent(fallbackT('mweb.follow.wantsToFollowYou'));
    fireEvent.click(button('mweb.follow.accept'));
    expect(button('mweb.follow.accept')).toBeDisabled();
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(accept).toHaveBeenCalledWith({ variables: { request_id: 'req1' } });
    expect(reject).not.toHaveBeenCalled();
  });

  it('denies it', async () => {
    mount();
    fireEvent.click(button('mweb.follow.reject'));
    await waitFor(() => expect(reject).toHaveBeenCalledWith({ variables: { request_id: 'req1' } }));
  });

  it('reports a failed answer and unlocks the buttons', async () => {
    accept.mockRejectedValue(new Error('gone'));
    mount();
    fireEvent.click(button('mweb.follow.accept'));
    await waitFor(() => expect(h.error).toHaveBeenCalled());
    expect(button('mweb.follow.accept')).toBeEnabled();
    expect(onChanged).not.toHaveBeenCalled();
  });
});
