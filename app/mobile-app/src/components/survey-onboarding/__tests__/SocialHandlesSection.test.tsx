import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import type { SocialHandles } from '@duncit/onboarding';
import type { BrandSocialLink } from '@duncit/utils';

import { SocialHandlesSection } from '@/components/survey-onboarding/SocialHandlesSection';
import { renderWithProviders } from '@/utils/test-utils';

const HANDLES: SocialHandles = {
  x_url: 'https://x.com/old-onboarding',
  instagram_url: '',
  youtube_url: '',
  facebook_url: '',
  website_url: 'https://duncit.com',
};

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('SocialHandlesSection', () => {
  it('lists the Marketing profiles in display order, unknown ones dropped, then the website', () => {
    const brandLinks = [
      { platform: 'TELEGRAM', url: 'https://t.me/duncit', tooltip: '' },
      { platform: 'MYSPACE', url: 'https://myspace.com/duncit', tooltip: '' },
      { platform: 'SNAPCHAT', url: 'https://snapchat.com/add/duncit', tooltip: '' },
      { platform: 'FACEBOOK', url: 'https://facebook.com/duncit', tooltip: '' },
    ] as BrandSocialLink[];
    renderWithProviders(<SocialHandlesSection handles={HANDLES} brandLinks={brandLinks} />);

    expect(screen.getByRole('heading', { name: 'Social Media Handles' })).toBeOnTheScreen();
    // Onboarding's own x_url is no longer drawn: Marketing owns the networks.
    expect(screen.getAllByRole('link').map((link) => link.props.testID)).toEqual([
      'onboarding-social-facebook',
      'onboarding-social-snapchat',
      'onboarding-social-telegram',
      'onboarding-social-website_url',
    ]);
    expect(screen.getByText('Snapchat')).toBeOnTheScreen();
    expect(screen.getByText('Duncit Website')).toBeOnTheScreen();
    expect(screen.getByLabelText('Duncit Website, opens in a new tab')).toBeOnTheScreen();
    expect(screen.getByLabelText('Facebook (opens in a new tab)')).toBeOnTheScreen();
  });

  it('hints the default words for an empty tooltip and Marketing’s own otherwise', () => {
    const brandLinks: BrandSocialLink[] = [
      { platform: 'LINKEDIN', url: 'https://linkedin.com/company/duncit', tooltip: '' },
      { platform: 'WHATSAPP', url: 'https://wa.me/911234567890', tooltip: 'Chat with us' },
    ];
    renderWithProviders(<SocialHandlesSection handles={null} brandLinks={brandLinks} />);

    expect(screen.getByHintText('Follow Duncit on LinkedIn')).toBeOnTheScreen();
    expect(screen.getByHintText('Chat with us')).toBeOnTheScreen();
  });

  it('opens a profile and the website when pressed', () => {
    const brandLinks: BrandSocialLink[] = [
      { platform: 'INSTAGRAM', url: 'https://instagram.com/duncit', tooltip: '' },
    ];
    renderWithProviders(<SocialHandlesSection handles={HANDLES} brandLinks={brandLinks} />);

    fireEvent.press(screen.getByTestId('onboarding-social-instagram'));
    fireEvent.press(screen.getByTestId('onboarding-social-website_url'));
    expect(jest.mocked(Linking.openURL).mock.calls).toEqual([
      ['https://instagram.com/duncit'],
      ['https://duncit.com'],
    ]);
  });

  it('shows only the website when Marketing switched every profile off', () => {
    renderWithProviders(<SocialHandlesSection handles={HANDLES} brandLinks={[]} />);
    expect(screen.getAllByRole('link').map((link) => link.props.testID)).toEqual([
      'onboarding-social-website_url',
    ]);
  });

  it('renders nothing when there is neither a profile nor a website', () => {
    renderWithProviders(
      <SocialHandlesSection handles={{ ...HANDLES, website_url: '' }} brandLinks={[]} />,
    );
    expect(screen.queryByTestId('onboarding-social-handles')).toBeNull();
  });
});
