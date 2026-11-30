/** "Why are you stopping these?" — asked after the choice is saved, answered in one tap, and never in the way. */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { OPT_OUT_REASONS, optOutReasonLabels } from '@duncit/utils';
import { fallbackT } from '../../../i18n/fallback';
import { OptOutReasonCard, useOptOutReason, type OptOutReasonState } from '..';

vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, error: vi.fn() } } };
});

beforeEach(() => vi.clearAllMocks());

const deferred = () => {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve: () => resolve() };
};

describe('useOptOutReason', () => {
  it('asks nothing until an opt-out is saved, and takes the question away on an opt-in', () => {
    const { result } = renderHook(() => useOptOutReason(vi.fn()));
    expect(result.current.step).toBe('hidden');
    act(() => result.current.afterSave(true));
    expect(result.current.step).toBe('hidden');
    act(() => result.current.afterSave(false));
    expect(result.current.step).toBe('asking');
    act(() => result.current.afterSave(true));
    expect(result.current.step).toBe('hidden');
  });

  it('saves the reason that was picked, busy while it does, and thanks for it', async () => {
    const answer = deferred();
    const save = vi.fn(() => answer.promise);
    const { result } = renderHook(() => useOptOutReason(save));
    act(() => result.current.afterSave(false));
    let picking: Promise<void> = Promise.resolve();
    act(() => {
      picking = result.current.pick('PRIVACY');
    });
    expect(save).toHaveBeenCalledWith('PRIVACY');
    expect(result.current).toMatchObject({ busy: true, step: 'asking' });
    await act(async () => {
      answer.resolve();
      await picking;
    });
    expect(result.current).toMatchObject({ busy: false, failed: false, step: 'thanked' });
  });

  it('keeps asking and says so when the reason could not be saved, then clears that on the next try', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(true);
    const { result } = renderHook(() => useOptOutReason(save));
    act(() => result.current.afterSave(false));
    await act(async () => result.current.pick('OTHER'));
    expect(result.current).toMatchObject({ busy: false, failed: true, step: 'asking' });
    expect(logs.mWeb.error).toHaveBeenCalledWith('useOptOutReason', 'save', expect.objectContaining({ reason: 'OTHER' }));
    await act(async () => result.current.pick('OTHER'));
    expect(result.current).toMatchObject({ failed: false, step: 'thanked' });
  });

  it('forgets a failure when the next change is saved', async () => {
    const { result } = renderHook(() => useOptOutReason(vi.fn().mockRejectedValue(new Error('offline'))));
    act(() => result.current.afterSave(false));
    await act(async () => result.current.pick('TOO_MANY'));
    expect(result.current.failed).toBe(true);
    act(() => result.current.afterSave(false));
    expect(result.current).toMatchObject({ failed: false, step: 'asking' });
  });

  it('is put away by Skip, saving nothing, and asks again after the next opt-out', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useOptOutReason(save));
    act(() => result.current.afterSave(false));
    act(() => result.current.skip());
    expect(result.current.step).toBe('hidden');
    expect(save).not.toHaveBeenCalled();
    act(() => result.current.afterSave(false));
    expect(result.current.step).toBe('asking');
  });
});

const state = (over: Partial<OptOutReasonState> = {}): OptOutReasonState => ({
  step: 'asking',
  busy: false,
  failed: false,
  afterSave: vi.fn(),
  skip: vi.fn(),
  pick: vi.fn().mockResolvedValue(undefined),
  ...over,
});

describe('OptOutReasonCard', () => {
  it('draws nothing while there is nothing to ask', () => {
    const { container } = render(<OptOutReasonCard state={state({ step: 'hidden' })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers every reason in words, says answering is optional, and passes on the one tapped', () => {
    const asking = state();
    render(<OptOutReasonCard state={asking} />);
    const labels = optOutReasonLabels(fallbackT);
    expect(screen.getByRole('heading', { name: 'Why are you stopping these?' })).toBeInTheDocument();
    expect(screen.getByText('Optional. Your choice is already saved.')).toBeInTheDocument();
    for (const reason of OPT_OUT_REASONS) {
      expect(screen.getByTestId(`opt-out-reason-${reason}`)).toHaveTextContent(labels[reason]);
    }
    fireEvent.click(screen.getByRole('button', { name: 'I never asked for these' }));
    expect(asking.pick).toHaveBeenCalledTimes(1);
    expect(asking.pick).toHaveBeenCalledWith('NEVER_ASKED');
    expect(asking.skip).not.toHaveBeenCalled();
  });

  it('skips without picking anything', () => {
    const asking = state();
    render(<OptOutReasonCard state={asking} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(asking.skip).toHaveBeenCalledTimes(1);
    expect(asking.pick).not.toHaveBeenCalled();
  });

  it('cannot be tapped twice while a reason is being saved', () => {
    const busy = state({ busy: true });
    render(<OptOutReasonCard state={busy} />);
    expect(screen.getByRole('button', { name: 'Skip' })).toBeDisabled();
    for (const reason of OPT_OUT_REASONS) {
      expect(screen.getByTestId(`opt-out-reason-${reason}`)).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('says a reason did not save, with the reasons still there to try again', () => {
    render(<OptOutReasonCard state={state({ failed: true })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save that. Please try again.');
    expect(screen.getByTestId('opt-out-reason-PRIVACY')).toBeInTheDocument();
  });

  it('thanks for the answer and stops asking', async () => {
    render(<OptOutReasonCard state={state({ step: 'thanked' })} />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Thanks for telling us.'));
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();
  });
});
