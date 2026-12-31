import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Dimensions, Linking } from 'react-native';
import { logs } from '@duncit/logs';
import { Text } from 'tamagui';

import { AuthAvatarsStrip } from '@/components/AuthAvatarsStrip';
import { AuthBackground, AuthHero } from '@/components/AuthBackground';
import { AuthCard } from '@/components/AuthCard';
import { AuthDivider } from '@/components/AuthDivider';
import { AuthLogo } from '@/components/AuthLogo';
import { AuthScaffold } from '@/components/AuthScaffold';
import { LegalLinks } from '@/components/LegalLinks';
import { useBranding } from '@/hooks/useBranding';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useBranding');
const mockedUseBranding = jest.mocked(useBranding);

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('@/stores/theme.store', () => ({
  useThemeStore: (selector: (s: { scheme: 'light' | 'dark' }) => unknown) =>
    selector({ scheme: mockScheme }),
}));

const brandingResult = (overrides: Record<string, unknown>) =>
  ({
    data: { branding: { app_name: 'Duncit', logo_url: '', primary_color: '#ff5757' } },
    isLoading: false,
    ...overrides,
  }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme = 'light';
  mockedUseBranding.mockReturnValue(brandingResult({}));
});

describe('AuthBackground', () => {
  it('renders children in light and dark schemes', () => {
    renderWithProviders(
      <AuthBackground>
        <Text testID="bg-child">hi</Text>
      </AuthBackground>,
    );
    expect(screen.getByTestId('bg-child')).toBeTruthy();
    mockScheme = 'dark';
    renderWithProviders(
      <AuthBackground>
        <Text testID="bg-child-dark">hi</Text>
      </AuthBackground>,
    );
    expect(screen.getByTestId('bg-child-dark')).toBeTruthy();
  });

  /*
    Both switches off is the state an untouched install is in, and the flat
    ground is what it draws — so the hero adds nothing around the heading.
  */
  it('draws no hero when neither backdrop switch is on', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: {
          branding: {
            login_background_image_enabled: false,
            login_background_image_url: 'https://cdn/pic.jpg',
            login_background_video_enabled: false,
            login_background_video_url: 'https://cdn/clip.mp4',
          },
        },
      }),
    );
    renderWithProviders(
      <AuthHero room={0}>
        <Text testID="bg-child">hi</Text>
      </AuthHero>,
    );
    expect(screen.queryByTestId('auth-backdrop-image')).toBeNull();
    expect(screen.queryByTestId('auth-backdrop-video')).toBeNull();
  });

  it('draws the image when only its switch is on', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: {
          branding: {
            login_background_image_enabled: true,
            login_background_image_url: 'https://cdn/pic.jpg',
            login_background_video_enabled: false,
            login_background_video_url: '',
          },
        },
      }),
    );
    renderWithProviders(
      <AuthHero room={0}>
        <Text testID="bg-child">hi</Text>
      </AuthHero>,
    );
    expect(screen.getByTestId('auth-backdrop-image')).toBeTruthy();
    expect(screen.queryByTestId('auth-backdrop-video')).toBeNull();
  });

  /* Video wins when both are on — the same precedence mWeb applies. */
  it('prefers the video when both switches are on', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: {
          branding: {
            login_background_image_enabled: true,
            login_background_image_url: 'https://cdn/pic.jpg',
            login_background_video_enabled: true,
            login_background_video_url: 'https://cdn/clip.mp4',
          },
        },
      }),
    );
    renderWithProviders(
      <AuthHero room={0}>
        <Text testID="bg-child">hi</Text>
      </AuthHero>,
    );
    expect(screen.getByTestId('auth-backdrop-video')).toBeTruthy();
  });

  /* A switch on with no asset behind it is nothing to draw, not a blank box. */
  it('draws nothing when a switch is on but its asset is missing', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: {
          branding: {
            login_background_image_enabled: true,
            login_background_image_url: '',
            login_background_video_enabled: true,
            login_background_video_url: '',
          },
        },
      }),
    );
    renderWithProviders(
      <AuthHero room={0}>
        <Text testID="bg-child">hi</Text>
      </AuthHero>,
    );
    expect(screen.queryByTestId('auth-backdrop-image')).toBeNull();
    expect(screen.queryByTestId('auth-backdrop-video')).toBeNull();
  });
});

describe('AuthCard', () => {
  it('renders children for the dark scheme', () => {
    mockScheme = 'dark';
    renderWithProviders(
      <AuthCard testID="card">
        <Text testID="card-child">x</Text>
      </AuthCard>,
    );
    expect(screen.getByTestId('card')).toBeTruthy();
    expect(screen.getByTestId('card-child')).toBeTruthy();
  });
});

describe('AuthDivider', () => {
  it('renders the default and a custom label', () => {
    const { rerender } = renderWithProviders(<AuthDivider />);
    expect(screen.getByText('OR')).toBeTruthy();
    rerender(<AuthDivider label="OR EMAIL" />);
    expect(screen.getByText('OR EMAIL')).toBeTruthy();
  });
});

describe('AuthAvatarsStrip', () => {
  it('renders the caption and avatars', () => {
    renderWithProviders(<AuthAvatarsStrip caption="New pods waiting" />);
    expect(screen.getByText('New pods waiting')).toBeTruthy();
    expect(screen.getByTestId('auth-avatars-strip')).toBeTruthy();
  });
});

describe('LegalLinks', () => {
  it('renders with the default prefix', () => {
    renderWithProviders(<LegalLinks />);
    expect(screen.getByTestId('legal-terms')).toBeTruthy();
  });

  it('opens the terms and privacy URLs', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    renderWithProviders(<LegalLinks prefix="By signing in," />);
    fireEvent.press(screen.getByTestId('legal-terms'));
    fireEvent.press(screen.getByTestId('legal-privacy'));
    expect(open).toHaveBeenCalledTimes(2);
    expect(open.mock.calls[0]?.[0]).toMatch(/terms/);
    expect(open.mock.calls[1]?.[0]).toMatch(/privacy/);
    open.mockRestore();
  });

  it('reports a link the phone refuses to open, instead of leaving the rejection unhandled', async () => {
    // iOS production: "Unable to open URL: …/terms-and-conditions" escaped as an unhandledrejection on Login.
    const refused = new Error('Unable to open URL: https://duncit.com/policy/terms-and-conditions');
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(refused);
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    renderWithProviders(<LegalLinks />);
    fireEvent.press(screen.getByTestId('legal-terms'));
    fireEvent.press(screen.getByTestId('legal-privacy'));
    await waitFor(() => expect(error).toHaveBeenCalledTimes(2));
    expect(error).toHaveBeenCalledWith('fire-and-forget', 'fireAndForget', { error: refused });
    error.mockRestore();
    open.mockRestore();
  });
});

describe('AuthLogo', () => {
  it('shows a spinner while branding loads', () => {
    mockedUseBranding.mockReturnValue(brandingResult({ data: undefined, isLoading: true }));
    renderWithProviders(<AuthLogo />);
    expect(screen.getByTestId('auth-logo-loading')).toBeTruthy();
  });

  it('renders a remote raster logo as an image and follows its aspect ratio on load', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: { branding: { app_name: 'Duncit', logo_url: 'https://cdn.duncit.com/logo.png' } },
      }),
    );
    renderWithProviders(<AuthLogo size={40} />);
    const img = screen.getByTestId('auth-logo-image');
    expect(img).toBeTruthy();
    // Defaults to a square box (no gap) before the natural size is known.
    expect(img.props.style).toMatchObject({ height: 40, width: 40 });
    // After load, width tracks the intrinsic aspect ratio (clamped to 4×).
    fireEvent(img, 'load', { source: { width: 200, height: 100 } });
    expect(screen.getByTestId('auth-logo-image').props.style).toMatchObject({
      height: 40,
      width: 80,
    });
    // Very wide marks are clamped to 4× the height.
    fireEvent(img, 'load', { source: { width: 1000, height: 100 } });
    expect(screen.getByTestId('auth-logo-image').props.style).toMatchObject({
      height: 40,
      width: 160,
    });
    // A load event without usable dimensions keeps the last known aspect.
    fireEvent(img, 'load', { source: { width: 0, height: 0 } });
    expect(screen.getByTestId('auth-logo-image').props.style).toMatchObject({
      height: 40,
      width: 160,
    });
  });

  it('clamps a very wide logo to the viewport width (minus padding)', () => {
    const dims = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 200, height: 800, scale: 1, fontScale: 1 });
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: { branding: { app_name: 'Duncit', logo_url: 'https://cdn.duncit.com/logo.png' } },
      }),
    );
    renderWithProviders(<AuthLogo size={80} />);
    const img = screen.getByTestId('auth-logo-image');
    // Wide art (aspect 5) → 80*5=400 and 80*4=320, but the viewport clamp
    // (200 − 48 = 152) wins so the mark never overflows a narrow phone.
    fireEvent(img, 'load', { source: { width: 500, height: 100 } });
    expect(screen.getByTestId('auth-logo-image').props.style).toMatchObject({
      height: 80,
      width: 152,
    });
    dims.mockRestore();
  });

  it('prefers the mobile-specific logo over the global one', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: {
          branding: {
            app_name: 'Duncit',
            logo_url: 'https://cdn.duncit.com/global.png',
            mobile_logo_url: 'https://cdn.duncit.com/mobile.png',
          },
        },
      }),
    );
    renderWithProviders(<AuthLogo />);
    expect(screen.getByTestId('auth-logo-image').props.source).toMatchObject({
      uri: 'https://cdn.duncit.com/mobile.png',
    });
  });

  it('falls back to the BUNDLED logo for an SVG/empty logo', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({ data: { branding: { app_name: 'Duncit', logo_url: '/duncit-logo.svg' } } }),
    );
    renderWithProviders(<AuthLogo />);
    expect(screen.getByTestId('auth-logo-fallback')).toBeTruthy();
  });

  it('renders the bundled logo even when branding has no app name', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({ data: { branding: { app_name: '', logo_url: '' } } }),
    );
    renderWithProviders(<AuthLogo />);
    expect(screen.getByTestId('auth-logo-fallback')).toBeTruthy();
  });

  it('swaps to the bundled logo when the remote image fails to load', () => {
    mockedUseBranding.mockReturnValue(
      brandingResult({
        data: { branding: { app_name: 'Duncit', logo_url: 'https://cdn.duncit.com/gone.png' } },
      }),
    );
    renderWithProviders(<AuthLogo />);
    // A deleted or unreachable branding URL errors at render time, not before.
    fireEvent(screen.getByTestId('auth-logo-image'), 'error');
    expect(screen.getByTestId('auth-logo-fallback')).toBeTruthy();
  });
});

describe('AuthScaffold', () => {
  it('renders the heading, accent word, subtitle, wordmark and children', () => {
    renderWithProviders(
      <AuthScaffold
        title="Welcome"
        accentWord="back."
        subtitle="Pick up where you left off"
        testID="scaffold"
      >
        <Text testID="scaffold-child">form</Text>
      </AuthScaffold>,
    );
    expect(screen.getByTestId('scaffold')).toBeTruthy();
    expect(screen.getByText('back.')).toBeTruthy();
    expect(screen.getByText('Pick up where you left off')).toBeTruthy();
    expect(screen.getByTestId('auth-wordmark').props.accessibilityLabel).toBe('Duncit');
    expect(screen.getByTestId('scaffold-child')).toBeTruthy();
  });
});

describe('AuthScaffold — over the top of the hero', () => {
  it('draws the way out the screen hands it, in the row above the heading', () => {
    renderWithProviders(
      <AuthScaffold title="Welcome back!" topAction={<Text>Getting started</Text>}>
        <Text>form</Text>
      </AuthScaffold>,
    );
    expect(screen.getByTestId('auth-top-row')).toHaveTextContent('Getting started');
  });
});
