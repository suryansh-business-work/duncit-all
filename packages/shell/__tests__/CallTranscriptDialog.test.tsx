/** A call's transcript: every state it can be in, and that it is watched only while it is being made. */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useQuery = vi.hoisted(() => vi.fn());
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useQuery,
}));

import CallTranscriptDialog from '../src/staff-chat/CallTranscriptDialog';

const startPolling = vi.fn();
const stopPolling = vi.fn();
const onClose = vi.fn();

const show = (answer: Record<string, unknown>) => {
  useQuery.mockReturnValue({ data: undefined, loading: false, error: undefined, startPolling, stopPolling, ...answer });
  return render(<CallTranscriptDialog callId="c-1" onClose={onClose} />);
};
const result = (over: Record<string, unknown>) => ({ data: { speechForSource: { job: { status: 'COMPLETED', progress: 100 }, transcript: null, analysis: null, ...over } } });

beforeEach(() => vi.clearAllMocks());

describe('CallTranscriptDialog', () => {
  it('asks for this call and closes', () => {
    show({ loading: true });
    expect(useQuery.mock.calls[0][1]).toMatchObject({ variables: { callId: 'c-1' } });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows why it could not be read', () => {
    show({ error: new Error('No connection') });
    expect(screen.getByRole('alert').textContent).toContain('No connection');
  });

  it('says when the recording was never turned into text', () => {
    show({ data: { speechForSource: null } });
    expect(screen.getByText('This recording was not turned into text.')).toBeTruthy();
    expect(startPolling).not.toHaveBeenCalled();
  });

  it.each([
    [0, null],
    [40, '40'],
  ])('watches one that is being made, at %s percent, and stops watching when it closes', (progress, shown) => {
    const { unmount } = show(result({ job: { status: 'TRANSCRIBING', progress } }));
    expect(screen.getByText('Turning the recording into text…')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(shown);
    expect(startPolling).toHaveBeenCalledTimes(1);
    unmount();
    expect(stopPolling).toHaveBeenCalledTimes(1);
  });

  it('says when it failed', () => {
    show(result({ job: { status: 'FAILED', progress: 0 } }));
    expect(screen.getByText('This recording could not be turned into text.')).toBeTruthy();
  });

  it('says when nothing was said', () => {
    show(result({ transcript: { segments: [] } }));
    expect(screen.getByText('Nothing was said in this recording.')).toBeTruthy();
  });

  it('shows the summary and the lines with their times, as plain text', () => {
    show(result({ transcript: { segments: [{ start_ms: 0, text: 'Hello' }, { start_ms: 65_000, text: '<b>Seats</b>' }] }, analysis: { summary: 'Two seats agreed.' } }));
    expect(screen.getByText('Two seats agreed.')).toBeTruthy();
    expect(screen.getByText('<b>Seats</b>')).toBeTruthy();
    expect(screen.getByText('1m 05s')).toBeTruthy();
    expect(startPolling).not.toHaveBeenCalled();
  });

  it('shows no summary heading when there is none', () => {
    show(result({ transcript: { segments: [{ start_ms: 0, text: 'Hello' }] } }));
    expect(screen.queryByText('Summary')).toBeNull();
  });
});
