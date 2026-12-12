import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react-native';

import { StudioAccessContext, useRecheckStudioAccess } from '../StudioAccessContext';

it('is a harmless no-op outside the gate', () => {
  const { result } = renderHook(() => useRecheckStudioAccess());
  expect(result.current()).toBeUndefined();
});

it('hands out the gate recheck inside the provider', () => {
  const recheck = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StudioAccessContext.Provider value={recheck}>{children}</StudioAccessContext.Provider>
  );
  const { result } = renderHook(() => useRecheckStudioAccess(), { wrapper });
  result.current();
  expect(recheck).toHaveBeenCalledTimes(1);
});
