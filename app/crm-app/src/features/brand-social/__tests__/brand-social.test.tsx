import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { BrandSocialRow } from '@/components/BrandSocialRow';
import { CrmAppBrandSocialLinksDocument } from '@/graphql/brandSocial';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;

beforeEach(() => {
  request.mockReset();
  jest.spyOn(logs.crmApp, 'error').mockImplementation(() => undefined);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

describe('BrandSocialRow', () => {
  it('asks for the public profiles and shows known ones in display order', async () => {
    request.mockResolvedValue({
      brandSocialLinks: [
        { platform: 'PINTEREST', url: 'https://pinterest.com/duncit', tooltip: '' },
        { platform: 'MYSPACE', url: 'https://myspace.com/duncit', tooltip: '' },
        { platform: 'THREADS', url: 'https://www.threads.net/@duncit', tooltip: '' },
        { platform: 'LINKEDIN', url: 'https://evil.example/duncit', tooltip: '' },
      ],
    });
    renderWithTheme(<BrandSocialRow />);

    expect(await screen.findByRole('heading', { name: 'Follow Duncit' })).toBeOnTheScreen();
    expect(request).toHaveBeenCalledWith(CrmAppBrandSocialLinksDocument, {});
    expect(screen.getAllByRole('link').map((link) => link.props.testID)).toEqual([
      'brand-social-threads',
      'brand-social-pinterest',
    ]);
    expect(screen.getByLabelText('Pinterest (opens in a new tab)')).toBeOnTheScreen();
  });

  it('hints the default words for an empty tooltip and Marketing’s own otherwise', async () => {
    request.mockResolvedValue({
      brandSocialLinks: [
        { platform: 'TELEGRAM', url: 'https://t.me/duncit', tooltip: '' },
        { platform: 'WHATSAPP', url: 'https://wa.me/911234567890', tooltip: 'Message the team' },
      ],
    });
    renderWithTheme(<BrandSocialRow />);

    expect(await screen.findByHintText('Follow Duncit on Telegram')).toBeOnTheScreen();
    expect(screen.getByHintText('Message the team')).toBeOnTheScreen();
  });

  it('opens the profile when its button is pressed', async () => {
    request.mockResolvedValue({
      brandSocialLinks: [{ platform: 'X', url: 'https://x.com/duncit', tooltip: '' }],
    });
    renderWithTheme(<BrandSocialRow testID="menu-social" />);

    fireEvent.press(await screen.findByTestId('menu-social-x'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://x.com/duncit');
  });

  it('draws nothing while loading and when every profile is switched off', async () => {
    request.mockResolvedValue({ brandSocialLinks: [] });
    renderWithTheme(<BrandSocialRow />);
    expect(screen.queryByTestId('brand-social')).toBeNull();

    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('brand-social')).toBeNull());
    expect(logs.crmApp.error).not.toHaveBeenCalled();
  });

  it('logs a failure and draws nothing', async () => {
    request.mockRejectedValue(new Error('offline'));
    renderWithTheme(<BrandSocialRow />);

    await waitFor(() =>
      expect(logs.crmApp.error).toHaveBeenCalledWith('crm-app/brand-social', 'links', {
        error: expect.any(String),
      }),
    );
    expect(screen.queryByTestId('brand-social')).toBeNull();
  });
});
