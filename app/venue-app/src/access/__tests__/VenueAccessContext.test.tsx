import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react-native';

import { VenueAccessContext, useRecheckVenueAccess } from '../VenueAccessContext';

it('is a harmless no-op outside the gate', () => {
  const { result } = renderHook(() => useRecheckVenueAccess());
  expect(result.current()).toBeUndefined();
});

it('hands out the gate recheck inside the provider', () => {
  const recheck = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <VenueAccessContext.Provider value={recheck}>{children}</VenueAccessContext.Provider>
  );
  const { result } = renderHook(() => useRecheckVenueAccess(), { wrapper });
  result.current();
  expect(recheck).toHaveBeenCalledTimes(1);
});
