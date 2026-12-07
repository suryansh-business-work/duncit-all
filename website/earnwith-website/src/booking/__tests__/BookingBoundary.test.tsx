// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOUNDARY_LOG_COMPONENT } from '@duncit/utils';
import { fill } from '@duncit/earn-meeting';
import { copy } from '@duncit/earn-meeting/testing';

const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn() }));
vi.mock('@duncit/logs', () => ({ logs: { website: { earnwith: log } } }));

const { BookingBoundary } = await import('../BookingBoundary');

let explode = true;
function Fragile() {
  if (explode) throw new Error('render failed for asha@example.com');
  return <p>Booking form</p>;
}

beforeEach(() => {
  explode = true;
  log.error.mockReset();
  log.warn.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('open', vi.fn());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const renderBoundary = () =>
  render(
    <BookingBoundary copy={copy} contactUrl="https://duncit.test/contact">
      <Fragile />
    </BookingBoundary>,
  );

describe('BookingBoundary', () => {
  it('shows Retry and Report in place of a crashed booking and logs the crash, scrubbed', () => {
    renderBoundary();

    expect(screen.getByRole('alert')).toHaveTextContent(copy.boundaryTitle);
    expect(log.error).toHaveBeenCalledTimes(1);
    const [route, component, data] = log.error.mock.calls[0];
    expect(route).toBe('/');
    expect(component).toBe(BOUNDARY_LOG_COMPONENT);
    expect(JSON.stringify(data)).not.toContain('asha@example.com');
    expect(data).toMatchObject({ event: 'CAUGHT', scope: 'page', surface: 'earnwith-website', crash_id: expect.any(String) });
    expect(screen.getByText(fill(copy.boundaryReference, { id: (data as { crash_id: string }).crash_id }))).toBeInTheDocument();
  });

  it('draws the booking again on Retry', async () => {
    renderBoundary();
    explode = false;
    await userEvent.setup().click(screen.getByRole('button', { name: copy.boundaryRetry }));
    expect(screen.getByText('Booking form')).toBeInTheDocument();
  });

  it('marks the crash reported once and opens the contact page on each Report', async () => {
    const user = userEvent.setup();
    renderBoundary();
    await user.click(screen.getByRole('button', { name: copy.boundaryReport }));
    await user.click(screen.getByRole('button', { name: copy.boundaryReport }));

    expect(screen.getByRole('status')).toHaveTextContent(copy.boundaryReported);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0][1]).toBe(BOUNDARY_LOG_COMPONENT);
    expect(log.warn.mock.calls[0][2]).toMatchObject({ event: 'REPORTED' });
    expect(globalThis.open).toHaveBeenCalledTimes(2);
    expect(globalThis.open).toHaveBeenCalledWith('https://duncit.test/contact', '_blank', 'noopener');
  });
});
