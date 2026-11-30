/** A screen that moved to another console: where an old bookmark is sent, and the link for a browser that stays. */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovedToConsole } from '../src';

const replace = vi.fn();

beforeEach(() => {
  replace.mockClear();
  vi.stubGlobal('location', { replace });
});
afterEach(() => vi.unstubAllGlobals());

const open = (address: string, to?: string) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <MovedToConsole origin="https://loyalty.duncit.com" to={to} notice="This screen moved." linkLabel="Open it there" />
    </MemoryRouter>,
  );

describe('MovedToConsole', () => {
  it('sends the browser to the same path on the other console, once', () => {
    const view = open('/coupons/c-1');
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('https://loyalty.duncit.com/coupons/c-1');
    view.rerender(
      <MemoryRouter initialEntries={['/coupons/c-1']}>
        <MovedToConsole origin="https://loyalty.duncit.com" notice="This screen moved." linkLabel="Open it there" />
      </MemoryRouter>,
    );
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('sends it to the address the screen has there when that changed', () => {
    open('/campaigns/mail-preferences', '/emails/mail-preferences');
    expect(replace).toHaveBeenCalledWith('https://loyalty.duncit.com/emails/mail-preferences');
  });

  it('carries the query string either way, so a bookmarked filter survives', () => {
    const first = open('/coupons?selectedtab=active&q=SAVE20');
    expect(replace).toHaveBeenLastCalledWith('https://loyalty.duncit.com/coupons?selectedtab=active&q=SAVE20');
    first.unmount();
    open('/old?range=90', '/new');
    expect(replace).toHaveBeenLastCalledWith('https://loyalty.duncit.com/new?range=90');
  });

  it('says what is happening and offers the same address as a link', () => {
    open('/coupons/c-1?tab=uses');
    expect(screen.getByRole('status')).toHaveTextContent('This screen moved.');
    expect(screen.getByRole('link', { name: 'Open it there' })).toHaveAttribute(
      'href',
      'https://loyalty.duncit.com/coupons/c-1?tab=uses',
    );
  });
});
