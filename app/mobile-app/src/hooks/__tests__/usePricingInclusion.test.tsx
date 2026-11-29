import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import {
  MyVenuePricingInclusionDocument,
  SetMyVenuePricingInclusionDocument,
  SetVenuePricingInclusionDocument,
  VenuePricingInclusionDefaultsDocument,
} from '@/graphql/pricing-inclusion';
import {
  useMyPricingInclusion,
  usePricingInclusionDefaults,
  useSaveVenuePricingInclusion,
} from '@/hooks/usePricingInclusion';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@duncit/logs', () => ({
  logs: { mobileApp: { error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() } },
}));
const mockRequest = graphqlRequest as jest.Mock;

const DEFAULTS = { gst_inclusive: true, commission_inclusive: false };

beforeEach(() => {
  mockRequest.mockReset();
  jest.mocked(logs.mobileApp.warn).mockClear();
});

describe('usePricingInclusionDefaults', () => {
  it("reads Finance's defaults for a signed-in user", async () => {
    mockRequest.mockResolvedValue({ venuePricingInclusionDefaults: DEFAULTS });
    const { result } = renderHook(() => usePricingInclusionDefaults());
    expect(result.current).toEqual({ defaults: null, loading: true });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.defaults).toEqual(DEFAULTS);
    expect(mockRequest).toHaveBeenCalledWith(VenuePricingInclusionDefaultsDocument, undefined, {
      auth: true,
    });
  });

  it('leaves the defaults empty and logs why when they cannot be read', async () => {
    const failure = new Error('offline');
    mockRequest.mockRejectedValue(failure);
    const { result } = renderHook(() => usePricingInclusionDefaults());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.defaults).toBeNull();
    expect(logs.mobileApp.warn).toHaveBeenCalledWith('usePricingInclusionDefaults', 'load', {
      error: failure,
    });
  });
});

describe('useMyPricingInclusion', () => {
  const mine = { venue_gst_inclusive: null, venue_commission_inclusive: true };

  it("reads the host's own switches with the defaults beside them", async () => {
    mockRequest.mockResolvedValue({
      myVenuePricingInclusion: mine,
      venuePricingInclusionDefaults: DEFAULTS,
    });
    const { result } = renderHook(() => useMyPricingInclusion());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.own).toEqual(mine);
    expect(result.current.defaults).toEqual(DEFAULTS);
    expect(mockRequest).toHaveBeenCalledWith(MyVenuePricingInclusionDocument, undefined, {
      auth: true,
    });
  });

  it('saves the switches and shows what the server stored', async () => {
    mockRequest.mockResolvedValueOnce({
      myVenuePricingInclusion: mine,
      venuePricingInclusionDefaults: DEFAULTS,
    });
    const { result } = renderHook(() => useMyPricingInclusion());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const stored = { venue_gst_inclusive: false, venue_commission_inclusive: null };
    mockRequest.mockResolvedValueOnce({ setMyVenuePricingInclusion: stored });
    await act(() => result.current.save(stored));
    expect(mockRequest).toHaveBeenLastCalledWith(
      SetMyVenuePricingInclusionDocument,
      { input: stored },
      { auth: true },
    );
    expect(result.current.own).toEqual(stored);
    expect(result.current.defaults).toEqual(DEFAULTS);
  });

  it('lets a refused save throw for the form to show, keeping what was stored', async () => {
    mockRequest.mockResolvedValueOnce({
      myVenuePricingInclusion: mine,
      venuePricingInclusionDefaults: DEFAULTS,
    });
    const { result } = renderHook(() => useMyPricingInclusion());
    await waitFor(() => expect(result.current.loading).toBe(false));
    mockRequest.mockRejectedValueOnce(new Error('Only hosts can do that'));
    await expect(
      result.current.save({ venue_gst_inclusive: true, venue_commission_inclusive: true }),
    ).rejects.toThrow('Only hosts can do that');
    expect(result.current.own).toEqual(mine);
  });

  it('has nothing to show when the read fails', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useMyPricingInclusion());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.own).toBeNull();
    expect(result.current.defaults).toBeNull();
  });
});

describe('useSaveVenuePricingInclusion', () => {
  it("saves the venue's switches by its id, then re-reads the venue", async () => {
    mockRequest.mockResolvedValue({ setVenuePricingInclusion: { id: 'v1' } });
    const onSaved = jest.fn();
    const { result } = renderHook(() => useSaveVenuePricingInclusion('v1', onSaved));
    const input = { venue_gst_inclusive: true, venue_commission_inclusive: null };
    await act(() => result.current(input));
    expect(mockRequest).toHaveBeenCalledWith(
      SetVenuePricingInclusionDocument,
      { venue_doc_id: 'v1', input },
      { auth: true },
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('re-reads nothing when the save is refused', async () => {
    mockRequest.mockRejectedValue(new Error('Not your venue'));
    const onSaved = jest.fn();
    const { result } = renderHook(() => useSaveVenuePricingInclusion('v1', onSaved));
    await expect(
      result.current({ venue_gst_inclusive: false, venue_commission_inclusive: false }),
    ).rejects.toThrow('Not your venue');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
