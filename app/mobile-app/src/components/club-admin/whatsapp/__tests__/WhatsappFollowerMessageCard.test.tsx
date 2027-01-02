import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { WhatsappFollowerMessageCard } from '@/components/club-admin/whatsapp/WhatsappFollowerMessageCard';
import { MessageClubWhatsappFollowersDocument } from '@/graphql/club-whatsapp';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) =>
    opts?.vars ? `${key}:${Object.values(opts.vars).join(',')}` : key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `on ${iso}` }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;

const mount = (lastSentAt: string | null = null) =>
  renderWithProviders(<WhatsappFollowerMessageCard clubId="c1" lastSentAt={lastSentAt} />);
const type = (update: string, link = '') => {
  fireEvent.changeText(screen.getByTestId('field-update'), update);
  fireEvent.changeText(screen.getByTestId('field-link'), link);
};
const send = () => fireEvent.press(screen.getByTestId('club-wa-follower-message-send'));

beforeEach(() => mockRequest.mockReset());

describe('WhatsappFollowerMessageCard', () => {
  it('keeps the send on the screen’s pinned bar', () => {
    mount();
    expect(
      within(screen.getByTestId('club-wa-follower-bar')).getByTestId(
        'club-wa-follower-message-send',
      ),
    ).toBeOnTheScreen();
  });

  it('says when the club last wrote to its followers', () => {
    mount('2031-01-01T10:00:00.000Z');
    expect(screen.getByText('directory.clubs.whatsapp.message.hint')).toBeOnTheScreen();
    expect(
      screen.getByText('directory.clubs.whatsapp.message.last:on 2031-01-01T10:00:00.000Z'),
    ).toBeOnTheScreen();
  });

  it('refuses a short update and a link that is not https, without asking', async () => {
    mount();
    expect(screen.queryByTestId('club-wa-follower-last')).toBeNull();
    type('short', 'http://duncit.com');
    send();
    expect(await screen.findByText('directory.clubs.whatsapp.message.short')).toBeOnTheScreen();
    expect(screen.getByText('directory.clubs.whatsapp.message.https')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-wa-follower-confirm-confirm')).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('asks first, sends once confirmed, says how many it reaches and clears the boxes', async () => {
    mockRequest.mockResolvedValue({
      messageClubWhatsappFollowers: { followers: 42, next_allowed_at: '2031-01-02T10:00:00.000Z' },
    });
    mount();
    type('Gate 2 this Sunday', 'https://duncit.com/c/runners');
    send();
    fireEvent.press(await screen.findByTestId('club-wa-follower-confirm-confirm'));
    expect(
      await screen.findByText(
        'directory.clubs.whatsapp.message.sent:42,on 2031-01-02T10:00:00.000Z',
      ),
    ).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledWith(
      MessageClubWhatsappFollowersDocument,
      {
        clubId: 'c1',
        input: { update: 'Gate 2 this Sunday', link: 'https://duncit.com/c/runners' },
      },
      { auth: true },
    );
    await waitFor(() => expect(screen.getByTestId('field-update').props.value).toBe(''));
    expect(screen.queryByTestId('club-wa-follower-confirm-confirm')).toBeNull();
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    mount();
    type('Gate 2 this Sunday');
    send();
    fireEvent.press(await screen.findByTestId('club-wa-follower-confirm-cancel'));
    await waitFor(() =>
      expect(screen.queryByTestId('club-wa-follower-confirm-confirm')).toBeNull(),
    );
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('leaves the link out so the club page is used, and says why a send was refused', async () => {
    mockRequest.mockRejectedValue(new Error('Once a day only'));
    mount();
    type('Gate 2 this Sunday');
    send();
    fireEvent.press(await screen.findByTestId('club-wa-follower-confirm-confirm'));
    expect(await screen.findByText('Once a day only')).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledWith(
      MessageClubWhatsappFollowersDocument,
      { clubId: 'c1', input: { update: 'Gate 2 this Sunday' } },
      { auth: true },
    );
    expect(screen.getByTestId('field-update').props.value).toBe('Gate 2 this Sunday');
  });

  it('falls back to the generic sentence when a refusal has no words', async () => {
    mockRequest.mockRejectedValue(new Error(''));
    mount();
    type('Gate 2 this Sunday');
    send();
    fireEvent.press(await screen.findByTestId('club-wa-follower-confirm-confirm'));
    expect(await screen.findByText('mweb.common.somethingWentWrong')).toBeOnTheScreen();
  });
});
