import { fireEvent, screen } from '@testing-library/react-native';

import { AuthWordmark } from '@/components/AuthWordmark';
import { useBranding } from '@/hooks/useBranding';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBranding');
const mockedUseBranding = jest.mocked(useBranding);

const branding = (data: unknown) => mockedUseBranding.mockReturnValue({ data } as never);
const mark = () => screen.getByTestId('auth-wordmark');

const URL = 'https://cdn.test/wordmark.png';
const REMOTE = { uri: URL };

describe('AuthWordmark', () => {
  it('draws the picture Branding holds, named for a screen reader, at the size asked for', () => {
    branding({ branding: { app_name: 'Duncit Studio', website_header_logo_url: URL } });
    renderWithProviders(<AuthWordmark size={40} />);

    expect(mark().props.source).toEqual(REMOTE);
    expect(mark().props.accessibilityLabel).toBe('Duncit Studio');
    expect(mark()).toHaveStyle({ width: 136, height: 60 });
  });

  it('takes the shape of the picture that loads, keeping its height', () => {
    branding({ branding: { app_name: 'Duncit', website_header_logo_url: URL } });
    renderWithProviders(<AuthWordmark size={40} />);

    fireEvent(mark(), 'load', { nativeEvent: { source: { width: 200, height: 200 } } });
    expect(mark()).toHaveStyle({ width: 60, height: 60 });
  });

  it('keeps its shape in a browser, whose load event names no source', () => {
    branding({ branding: { app_name: 'Duncit', website_header_logo_url: URL } });
    renderWithProviders(<AuthWordmark size={40} />);

    fireEvent(mark(), 'load', { nativeEvent: { type: 'load' } });
    expect(mark()).toHaveStyle({ width: 136, height: 60 });
  });

  it('falls back to the bundled artwork when the picture cannot load', () => {
    branding({ branding: { app_name: 'Duncit', website_header_logo_url: URL } });
    renderWithProviders(<AuthWordmark size={40} />);

    fireEvent(mark(), 'error');
    expect(mark().props.source).not.toEqual(REMOTE);
  });

  it('draws the bundled artwork, called Duncit, until Branding answers', () => {
    branding(undefined);
    renderWithProviders(<AuthWordmark size={28} />);

    expect(mark().props.source).not.toEqual(REMOTE);
    expect(mark().props.accessibilityLabel).toBe('Duncit');
    expect(mark()).toHaveStyle({ width: 95 });
  });
});
