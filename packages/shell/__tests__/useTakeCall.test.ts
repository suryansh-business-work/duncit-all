/** A recording belongs to the call it was taken on, however late it is ready. */
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';

import { useTakeCall } from '../src/staff-chat/useTakeCall';

type Args = Parameters<typeof useTakeCall>;
const mount = (...initial: Args) => renderHook((args: Args) => useTakeCall(...args), { initialProps: initial });

it('settles on the recorded call and stays there through the next one', () => {
  const { result, rerender } = mount('RECORDING', 'connected', null);
  expect(result.current).toBeNull();
  rerender(['UPLOADING', 'idle', 'call-a']);
  expect(result.current).toBe('call-a');
  rerender(['CONVERTING', 'incoming', null]);
  rerender(['READY', 'idle', 'call-b']);
  expect(result.current).toBe('call-a');
});

it('never takes the row of a call that came after an unsaved one', () => {
  const { result, rerender } = mount('RECORDING', 'connected', null);
  rerender(['UPLOADING', 'idle', null]);
  rerender(['CONVERTING', 'ringing', null]);
  rerender(['READY', 'idle', 'call-b']);
  expect(result.current).toBeNull();
});

it('ignores a call nothing was recorded on', () => {
  expect(mount('IDLE', 'idle', 'call-a').result.current).toBeNull();
});

it('starts over with each take', () => {
  const { result, rerender } = mount('RECORDING', 'connected', null);
  rerender(['READY', 'idle', 'call-a']);
  rerender(['IDLE', 'ringing', null]);
  rerender(['RECORDING', 'connected', null]);
  expect(result.current).toBeNull();
  rerender(['UPLOADING', 'idle', 'call-c']);
  expect(result.current).toBe('call-c');
});
