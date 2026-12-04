import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../testkit';
import { FollowerMessageCard } from '../../src/club/follower-message';
import { MESSAGE_CLUB_WHATSAPP_FOLLOWERS } from '../../src/club/queries';

const confirm = vi.hoisted(() => vi.fn());
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), useConfirm: () => confirm }));

const answer = (result: object, check: (vars: { clubId: string; input: object }) => boolean = () => true) => ({
  request: { query: MESSAGE_CLUB_WHATSAPP_FOLLOWERS, variables: check },
  result,
  maxUsageCount: 5,
});
const write = (update: string, link = '') => {
  fireEvent.change(screen.getByLabelText('Your update'), { target: { value: update } });
  fireEvent.change(screen.getByLabelText(/Link/), { target: { value: link } });
  fireEvent.click(screen.getByTestId('club-wa-follower-message-send'));
};

beforeEach(() => confirm.mockReset().mockResolvedValue(true));

describe('FollowerMessageCard', () => {
  it('asks first, sends the update with the club page as the link, says how many followers and clears the form', async () => {
    const sent = vi.fn(() => ({ data: { messageClubWhatsappFollowers: { __typename: 'ClubWhatsappFollowerMessageResult', followers: 42, next_allowed_at: '2026-12-03T10:00:00.000Z' } } }));
    renderWithProviders(<FollowerMessageCard clubId="c1" lastSentAt={null} />, { mocks: [{ ...answer({}, (vars) => JSON.stringify(vars) === JSON.stringify({ clubId: 'c1', input: { update: 'Gate 2 this Sunday' } })), result: sent }] });
    write('Gate 2 this Sunday');
    expect(await screen.findByText(/On its way to 42 followers/)).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Write to every follower?' }));
    expect(sent).toHaveBeenCalled();
    expect(screen.getByLabelText('Your update')).toHaveValue('');
  });

  it('sends a link when one is given', async () => {
    const sent = vi.fn(() => ({ data: { messageClubWhatsappFollowers: { __typename: 'ClubWhatsappFollowerMessageResult', followers: 1, next_allowed_at: '2026-12-03T10:00:00.000Z' } } }));
    renderWithProviders(<FollowerMessageCard clubId="c1" lastSentAt={null} />, { mocks: [{ ...answer({}, (vars) => JSON.stringify(vars.input) === JSON.stringify({ update: 'Gate 2 this Sunday', link: 'https://duncit.com/x' })), result: sent }] });
    write('Gate 2 this Sunday', 'https://duncit.com/x');
    await waitFor(() => expect(sent).toHaveBeenCalled());
  });

  it('sends nothing when the person says no, or the update is too short', async () => {
    const sent = vi.fn();
    renderWithProviders(<FollowerMessageCard clubId="c1" lastSentAt={null} />, { mocks: [{ ...answer({}), result: sent }] });
    write('short');
    expect(await screen.findByText('Write at least 10 characters.')).toBeInTheDocument();
    confirm.mockResolvedValueOnce(false);
    write('Gate 2 this Sunday');
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(sent).not.toHaveBeenCalled();
  });

  it('shows the last send, and the server’s refusal', async () => {
    renderWithProviders(<FollowerMessageCard clubId="c1" lastSentAt="2026-12-02T10:00:00.000Z" />, { mocks: [answer({ errors: [new GraphQLError('This club already wrote to its followers in the last 24 hours.')] })] });
    expect(screen.getByText(/^Last sent/)).toBeInTheDocument();
    write('Gate 2 this Sunday');
    expect(await screen.findByText('This club already wrote to its followers in the last 24 hours.')).toBeInTheDocument();
  });

  it('copes with an empty answer', async () => {
    renderWithProviders(<FollowerMessageCard clubId="c1" lastSentAt={null} />, { mocks: [answer({ data: { messageClubWhatsappFollowers: null } })] });
    write('Gate 2 this Sunday');
    expect(await screen.findByText(/On its way to 0 followers/)).toBeInTheDocument();
  });
});
