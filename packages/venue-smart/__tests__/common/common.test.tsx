import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { venueSmartBillOf, venueSmartPath } from '../../src/common';
import { isFeatureOff, smartErrorCode, smartErrorMessage } from '../../src/common/errors';
import { SmartHost, useReread, useSmartHost } from '../../src/common/host';
import { makeHost } from './floor';

function Navigates() {
  const { onNavigate } = useSmartHost();
  return (
    <button type="button" onClick={() => onNavigate({ to: 'devices' })}>
      Devices
    </button>
  );
}

function Rereads({ refetch }: Readonly<{ refetch: () => Promise<unknown> }>) {
  const reread = useReread();
  return (
    <button type="button" onClick={reread(refetch, 'spec')}>
      Again
    </button>
  );
}

describe('the host of a tool', () => {
  it('hands its navigation to every part inside it', () => {
    const host = makeHost();
    render(
      <SmartHost {...host}>
        <Navigates />
      </SmartHost>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Devices' }));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'devices' });
  });

  it('logs a part that tries to leave a tool with nowhere to go', () => {
    const { logger } = makeHost();
    render(
      <SmartHost logger={logger}>
        <Navigates />
      </SmartHost>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Devices' }));
    expect(logger.warn).toHaveBeenCalledWith('venue-smart', 'navigate', { to: 'devices' });
  });

  it('refuses a part rendered outside its tool', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Navigates />)).toThrow('useSmartHost: a Venue Smart part was rendered outside its tool (SmartHost is missing).');
    quiet.mockRestore();
  });

  it('logs a failed Try again through the host logger instead of dropping it', async () => {
    const host = makeHost();
    const refetch = vi.fn(() => Promise.reject(new Error('offline')));
    render(
      <SmartHost {...host}>
        <Rereads refetch={refetch} />
      </SmartHost>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(host.logger.error).toHaveBeenCalled());
    expect(JSON.stringify(vi.mocked(host.logger.error).mock.calls[0])).toContain('spec');
  });
});

describe('venueSmartPath', () => {
  it('maps every place to the Studio catalogue route', () => {
    expect(venueSmartPath({ to: 'tables' })).toBe('/venues/smart/tables');
    expect(venueSmartPath({ to: 'devices' })).toBe('/venues/smart/devices');
    expect(venueSmartPath({ to: 'cameras' })).toBe('/venues/smart/cameras');
    expect(venueSmartPath({ to: 'table', id: 't-1' })).toBe('/venues/smart/tables/t-1');
    expect(venueSmartPath({ to: 'camera', id: 'cam-1' })).toBe('/venues/smart/cameras/cam-1');
  });

  it('opens a bill on the counter for its own venue only', () => {
    const path = venueSmartPath({ to: 'bill', id: 'o&7', venueId: 'v-1' });
    expect(path).toBe('/venues/smart/pos?venue=v-1&bill=o%267');
    const params = new URL(path, 'https://duncit.test').searchParams;
    expect(venueSmartBillOf(params, 'v-1')).toBe('o&7');
    // The picker moved to another venue: that counter opens with no bill.
    expect(venueSmartBillOf(params, 'v-2')).toBeNull();
    expect(venueSmartBillOf(new URLSearchParams('selectedtab=paid'), 'v-1')).toBeNull();
    expect(venueSmartBillOf(new URLSearchParams('venue=v-1'), 'v-1')).toBeNull();
  });

  it('keeps an id with a slash inside its own segment', () => {
    expect(venueSmartPath({ to: 'table', id: 'a/b' })).toBe('/venues/smart/tables/a%2Fb');
  });
});

describe('Venue Smart errors', () => {
  const t = (key: string) => `copy:${key}`;

  it('reads the server code, and none from a network failure', () => {
    const refused = { errors: [{ message: 'off', extensions: { code: 'FEATURE_DISABLED' } }] };
    expect(smartErrorCode(refused)).toBe('FEATURE_DISABLED');
    expect(isFeatureOff(refused)).toBe(true);
    expect(smartErrorCode(new Error('Failed to fetch'))).toBe('');
    expect(isFeatureOff(new Error('Failed to fetch'))).toBe(false);
  });

  it('gives no code when the server sent a code that is not text', () => {
    expect(smartErrorCode({ errors: [{ message: 'odd', extensions: { code: 42 } }] })).toBe('');
  });

  it('says the server sentence, or the page sentence when there is none', () => {
    expect(smartErrorMessage(t, { errors: [{ message: 'Too many cameras' }] }, 'page.failed')).toBe('Too many cameras');
    expect(smartErrorMessage(t, null, 'page.failed')).toBe('copy:page.failed');
  });
});
