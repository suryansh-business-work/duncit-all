import { renderHook } from '@testing-library/react-native';
import type { StudioOptionItem } from '@duncit/utils';

import { VENUE_ONLY, useVenueStudioMenu, venueEntry } from '../useVenueStudioMenu';

let mockMeData: { me?: { roles?: string[] } } | undefined;
const mockUseStudioMenu = jest.fn();
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: mockMeData }) }));
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string) => key === 'auto_pods',
}));
jest.mock('@/hooks/useStudioMenu', () => ({
  useStudioMenu: (...args: unknown[]) => mockUseStudioMenu(...args),
}));

const a = { key: 'a' } as StudioOptionItem;
const b = { key: 'b' } as StudioOptionItem;
const c = { key: 'c' } as StudioOptionItem;

beforeEach(() => {
  mockUseStudioMenu.mockReturnValue({
    sections: [{ items: [a, b] }, { items: [c] }],
    countFor: jest.fn(),
  });
});

it('asks the member Studio menu for the venue studio alone', () => {
  mockMeData = { me: { roles: ['VENUE_OWNER'] } };
  const { result } = renderHook(() => useVenueStudioMenu());
  expect(mockUseStudioMenu).toHaveBeenCalledWith('VENUE', ['VENUE_OWNER'], VENUE_ONLY, true);
  expect(VENUE_ONLY).toEqual(['VENUE']);
  expect(result.current.roles).toEqual(['VENUE_OWNER']);
});

it('flattens every section into one list, keeping the menu helpers', () => {
  mockMeData = { me: { roles: [] } };
  const { result } = renderHook(() => useVenueStudioMenu());
  expect(result.current.items).toEqual([a, b, c]);
  expect(result.current.countFor).toEqual(expect.any(Function));
});

it('uses no roles before the profile has loaded', () => {
  mockMeData = undefined;
  const { result } = renderHook(() => useVenueStudioMenu());
  expect(result.current.roles).toEqual([]);
});

it('opens an option in the venue studio', () => {
  expect(venueEntry(a)).toEqual({ mode: 'VENUE', item: a });
});
