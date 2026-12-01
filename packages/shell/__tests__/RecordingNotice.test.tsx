/** What each side of a recorded call sees. */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import RecordingNotice from '../src/staff-chat/RecordingNotice';

const consent = (over: Record<string, unknown> = {}) => ({
  ask: 'IDLE',
  asked: false,
  peerRecording: false,
  toggle: vi.fn(),
  reply: vi.fn(),
  stopPeer: vi.fn(),
  dismiss: vi.fn(),
  ...over,
});

const show = (over: Record<string, unknown> = {}) => {
  const value = consent(over);
  render(<RecordingNotice consent={value as never} peerName="Vikram" />);
  return value;
};

describe('RecordingNotice', () => {
  it('says nothing when nothing is going on', () => {
    show();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('asks by name, says what happens to the recording, and passes the answer on', () => {
    const value = show({ asked: true });
    expect(screen.getByText('Vikram wants to record this call')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('turned into text');
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    fireEvent.click(screen.getByRole('button', { name: 'Don’t allow' }));
    expect(value.reply.mock.calls).toEqual([[true], [false]]);
  });

  it('keeps saying so while they record, with a way to stop it', () => {
    const value = show({ peerRecording: true });
    expect(screen.getByRole('alert').textContent).toContain('Vikram is recording this call');
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    expect(value.stopPeer).toHaveBeenCalledTimes(1);
  });

  it('waits without a close button', () => {
    show({ ask: 'WAITING' });
    expect(screen.getByRole('status').textContent).toContain('Waiting for Vikram');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['NO_ANSWER', 'has not answered'],
    ['REFUSED', 'did not allow'],
  ])('%s says nothing is being recorded and can be put away', (ask, words) => {
    const value = show({ ask });
    expect(screen.getByRole('status').textContent).toContain(words);
    expect(screen.getByRole('status').textContent).toContain('Nothing is being recorded');
    fireEvent.click(screen.getByRole('button'));
    expect(value.dismiss).toHaveBeenCalledTimes(1);
  });
});
