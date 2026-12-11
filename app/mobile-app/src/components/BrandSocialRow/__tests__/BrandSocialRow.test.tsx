import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import type { BrandSocialLink } from '@duncit/utils';

import { BrandSocialRow } from '@/components/BrandSocialRow';
import { useBrandSocialLinks } from '@/hooks/useBrandSocialLinks';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBrandSocialLinks', () => ({ useBrandSocialLinks: jest.fn() }));

const mockLinks = jest.mocked(useBrandSocialLinks);

function serve(links: BrandSocialLink[], loading = false) {
  mockLinks.mockReturnValue({ links, loading });
}

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('BrandSocialRow', () => {
  it('shows the heading and one button per profile, in the order given', () => {
    serve([
      { platform: 'FACEBOOK', url: 'https://facebook.com/duncit', tooltip: '' },
      { platform: 'THREADS', url: 'https://threads.net/@duncit', tooltip: '' },
      { platform: 'PINTEREST', url: 'https://pinterest.com/duncit', tooltip: '' },
    ]);
    renderWithProviders(<BrandSocialRow />);

    expect(screen.getByRole('heading', { name: 'Follow Duncit' })).toBeOnTheScreen();
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.props.testID)).toEqual([
      'brand-social-facebook',
      'brand-social-threads',
      'brand-social-pinterest',
    ]);
    expect(screen.getByLabelText('Threads (opens in a new tab)')).toBeOnTheScreen();
  });

  it('hints the default words when Marketing left the tooltip empty, else its own', () => {
    serve([
      { platform: 'INSTAGRAM', url: 'https://instagram.com/duncit', tooltip: '' },
      { platform: 'X', url: 'https://x.com/duncit', tooltip: 'News first on X' },
    ]);
    renderWithProviders(<BrandSocialRow />);

    expect(screen.getByHintText('Follow Duncit on Instagram')).toBeOnTheScreen();
    expect(screen.getByHintText('News first on X')).toBeOnTheScreen();
    expect(screen.queryByHintText('Follow Duncit on X')).toBeNull();
  });

  it('opens the profile when its button is pressed', () => {
    serve([{ platform: 'YOUTUBE', url: 'https://youtube.com/@duncit', tooltip: '' }]);
    renderWithProviders(<BrandSocialRow testID="settings-social" />);

    fireEvent.press(screen.getByTestId('settings-social-youtube'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://youtube.com/@duncit');
  });

  it('draws nothing while loading or when no profile is switched on', () => {
    serve([], true);
    const { rerender } = renderWithProviders(<BrandSocialRow />);
    expect(screen.queryByTestId('brand-social')).toBeNull();

    serve([]);
    rerender(<BrandSocialRow />);
    expect(screen.queryByTestId('brand-social')).toBeNull();
    expect(screen.queryByText('Follow Duncit')).toBeNull();
  });
});
