import { screen } from '@testing-library/react-native';

import { ClubSocialLinks } from '../ClubSocialLinks';
import { renderWithProviders } from '@/utils/test-utils';

const club = { club_whats_app_group_link: 'https://wa.me/1' };

describe('ClubSocialLinks', () => {
  it('is bare pills where the caller heads its own section', () => {
    renderWithProviders(<ClubSocialLinks club={club} />);
    expect(screen.getByTestId('club-chat-group')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-social-links')).toBeNull();
  });

  it('carries its heading on the club page', () => {
    renderWithProviders(<ClubSocialLinks club={club} title="Connect" />);
    expect(screen.getByTestId('club-social-links')).toHaveTextContent(/Connect/);
  });

  it('draws nothing, heading included, for a club with no links', () => {
    renderWithProviders(<ClubSocialLinks club={{}} title="Connect" />);
    expect(screen.queryByText('Connect')).toBeNull();
  });
});
