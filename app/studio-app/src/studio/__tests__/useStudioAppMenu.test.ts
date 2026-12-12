import { renderHook } from '@testing-library/react-native';
import type { StudioOptionItem } from '@duncit/utils';

import { studioEntry, useStudioAppMenu } from '../useStudioAppMenu';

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

it.each(['VENUE', 'HOST', 'CLUB', 'ECOMM'] as const)(
  'asks the member Studio menu for the %s studio alone',
  (mode) => {
    mockMeData = { me: { roles: ['HOST'] } };
    const { result } = renderHook(() => useStudioAppMenu(mode));
    expect(mockUseStudioMenu).toHaveBeenCalledWith(mode, ['HOST'], [mode], true);
    expect(result.current.roles).toEqual(['HOST']);
  },
);

it('flattens every section into one list, keeping the menu helpers', () => {
  mockMeData = { me: { roles: [] } };
  const { result } = renderHook(() => useStudioAppMenu('VENUE'));
  expect(result.current.items).toEqual([a, b, c]);
  expect(result.current.countFor).toEqual(expect.any(Function));
});

it('uses no roles before the profile has loaded', () => {
  mockMeData = undefined;
  const { result } = renderHook(() => useStudioAppMenu('HOST'));
  expect(result.current.roles).toEqual([]);
});

it('opens an option in the given studio', () => {
  expect(studioEntry('CLUB', a)).toEqual({ mode: 'CLUB', item: a });
});
