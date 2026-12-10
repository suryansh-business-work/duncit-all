import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { useSettledQuery } from '@/hooks/useSettledQuery';

jest.useFakeTimers();

type Vars = { amount: number };

const mount = (ask: (vars: Vars) => Promise<string>, vars: Vars | null = { amount: 1 }) =>
  renderHook(
    ({ v }: { v: Vars | null }) => useSettledQuery<Vars, string>(v, ask, 'failed', 'test'),
    {
      initialProps: { v: vars },
    },
  );

const settle = async () => {
  await act(async () => {
    jest.advanceTimersByTime(600);
  });
};

describe('useSettledQuery', () => {
  it('asks nothing while there are no inputs', () => {
    const ask = jest.fn();
    const { result } = mount(ask, null);
    expect(result.current).toEqual({ result: null, error: null, isLoading: false });
    jest.advanceTimersByTime(1000);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks for the first inputs at once, then once typing stops, for the settled inputs only', async () => {
    const ask = jest.fn((vars: Vars) => Promise.resolve(`answer ${vars.amount}`));
    const { result, rerender } = mount(ask);
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.result).toBe('answer 1'));
    rerender({ v: { amount: 2 } });
    rerender({ v: { amount: 3 } });
    expect(ask).toHaveBeenCalledTimes(1);
    await settle();
    await waitFor(() => expect(result.current.result).toBe('answer 3'));
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask).toHaveBeenLastCalledWith({ amount: 3 });
    expect(result.current.isLoading).toBe(false);
  });

  it('hides the last answer at once when the inputs change, and loads until the new one lands', async () => {
    const ask = jest.fn((vars: Vars) => Promise.resolve(`answer ${vars.amount}`));
    const { result, rerender } = mount(ask);
    await settle();
    await waitFor(() => expect(result.current.result).toBe('answer 1'));
    rerender({ v: { amount: 2 } });
    expect(result.current).toEqual({ result: null, error: null, isLoading: true });
    await settle();
    await waitFor(() => expect(result.current.result).toBe('answer 2'));
  });

  it('drops a late answer for inputs already replaced', async () => {
    let first: (value: string) => void = () => undefined;
    const ask = jest
      .fn<Promise<string>, [Vars]>()
      .mockImplementationOnce(() => new Promise((resolve) => (first = resolve)))
      .mockResolvedValueOnce('answer 2');
    const { result, rerender } = mount(ask);
    await settle();
    rerender({ v: { amount: 2 } });
    await settle();
    await waitFor(() => expect(result.current.result).toBe('answer 2'));
    await act(async () => first('answer 1'));
    expect(result.current.result).toBe('answer 2');
  });

  it("says why a request failed, falling back to the caller's words, and logs it", async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const ask = jest
      .fn<Promise<string>, [Vars]>()
      .mockRejectedValueOnce(new Error('down'))
      .mockRejectedValueOnce(new Error(''));
    const { result, rerender } = mount(ask);
    await settle();
    await waitFor(() => expect(result.current.error).toBe('down'));
    expect(result.current.result).toBeNull();
    expect(warn).toHaveBeenCalledWith('test', 'query', { error: expect.any(Error) });
    rerender({ v: { amount: 2 } });
    await settle();
    await waitFor(() => expect(result.current.error).toBe('failed'));
    warn.mockRestore();
  });

  it('ignores a failure that lands after the inputs were cleared', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    let fail: (error: Error) => void = () => undefined;
    const ask = jest.fn(() => new Promise<string>((_resolve, reject) => (fail = reject)));
    const { result, rerender } = mount(ask);
    await settle();
    rerender({ v: null });
    // The cleared inputs settle, so the request in flight no longer counts.
    await settle();
    await act(async () => fail(new Error('late')));
    expect(result.current).toEqual({ result: null, error: null, isLoading: false });
    warn.mockRestore();
  });
});
