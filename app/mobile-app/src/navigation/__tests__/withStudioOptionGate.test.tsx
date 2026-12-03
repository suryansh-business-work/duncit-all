import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { withStudioOptionGate } from '@/navigation/withStudioOptionGate';

const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: mockReplace }),
}));

let mockFlags: Record<string, boolean> = {};
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string, fallback: boolean) => mockFlags[key] ?? fallback,
}));

let mockRoles: string[] | undefined;
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: mockRoles ? { me: { roles: mockRoles } } : undefined }),
}));

function Calendar({ label }: Readonly<{ label: string }>) {
  return <Text testID="calendar">{label}</Text>;
}
const GatedCalendar = withStudioOptionGate(Calendar, {
  flag: 'app_studio_venue_calendar',
  role: 'VENUE_OWNER',
  options: 'VenueOptions',
});

beforeEach(() => {
  mockReplace.mockClear();
  mockFlags = {};
  mockRoles = ['USER', 'VENUE_OWNER'];
});

describe('withStudioOptionGate', () => {
  it('renders the screen with its props for a venue owner while the flag is on', () => {
    mockFlags = { app_studio_venue_calendar: true };
    render(<GatedCalendar label="Calendar" />);
    expect(screen.getByTestId('calendar')).toHaveTextContent('Calendar');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('treats a flag the server has not answered yet as on', () => {
    render(<GatedCalendar label="Calendar" />);
    expect(screen.getByTestId('calendar')).toBeTruthy();
  });

  it("goes back to the studio's Options screen when the flag is off, before any role check", () => {
    mockFlags = { app_studio_venue_calendar: false };
    mockRoles = ['USER'];
    render(<GatedCalendar label="Calendar" />);
    expect(screen.queryByTestId('calendar')).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('VenueOptions');
    expect(mockReplace).not.toHaveBeenCalledWith('Home', undefined);
  });

  it('sends somebody without the role Home', () => {
    mockRoles = ['USER', 'HOST'];
    render(<GatedCalendar label="Calendar" />);
    expect(screen.queryByTestId('calendar')).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('Home', undefined);
  });

  it('decides nothing until the account has loaded', () => {
    mockRoles = undefined;
    render(<GatedCalendar label="Calendar" />);
    expect(screen.queryByTestId('calendar')).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('names itself after the screen it wraps, for the navigator tree', () => {
    expect(GatedCalendar.displayName).toBe('withStudioFlag(withStudioOptionGate(Calendar))');
  });

  it('keeps a Brand Studio page to brand partners, and falls back to Brand options while its flag is off', () => {
    const GatedBrands = withStudioOptionGate(Calendar, {
      flag: 'app_studio_brand_brands',
      role: 'ECOMM_MANAGER',
      options: 'BrandOptions',
    });
    mockRoles = ['USER', 'ECOMM_MANAGER'];
    const view = render(<GatedBrands label="Brands" />);
    expect(screen.getByTestId('calendar')).toHaveTextContent('Brands');
    view.unmount();
    mockFlags = { app_studio_brand_brands: false };
    render(<GatedBrands label="Brands" />);
    expect(mockReplace).toHaveBeenCalledWith('BrandOptions');
  });
});
