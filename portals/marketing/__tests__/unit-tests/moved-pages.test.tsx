/**
 * The screens that left Marketing: an old bookmark must land on the same screen
 * in the console that has it now. App.tsx's own routes are in app.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import { MovedToCommunications, MovedToLoyalty } from '../../src/components/MovedPages';
import { urlConfigs } from '../../src/config/url-configs';
import { renderWithProviders } from '../testkit';

const replace = vi.fn();

beforeEach(() => {
  replace.mockClear();
  vi.stubGlobal('location', { ...globalThis.location, replace });
});
afterEach(() => vi.unstubAllGlobals());

const { loyaltyUrl, communicationsUrl } = urlConfigs;

const routes = (
  <>
    <Route path="/campaigns/mail-preferences" element={<MovedToCommunications to="/emails/mail-preferences" />} />
    <Route path="/coupons/*" element={<MovedToLoyalty />} />
  </>
);
const open = (address: string) => renderWithProviders(<div />, { initialEntries: [address], routes });

describe('Coupons are Loyalty’s', () => {
  it.each([
    ['/coupons', '/coupons'],
    ['/coupons/c-1', '/coupons/c-1'],
    ['/coupons?q=SAVE20', '/coupons?q=SAVE20'],
  ])('%s opens the same screen there', (from, to) => {
    open(from);
    expect(screen.getByText('This screen moved to the Loyalty console. Taking you there…')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open it in the Loyalty console' })).toHaveAttribute('href', `${loyaltyUrl}${to}`);
    expect(replace).toHaveBeenCalledWith(`${loyaltyUrl}${to}`);
  });
});

describe('Mail Preferences are Communications’', () => {
  it.each([
    ['/campaigns/mail-preferences', '/emails/mail-preferences'],
    ['/campaigns/mail-preferences?range=90', '/emails/mail-preferences?range=90'],
  ])('%s opens the page at its address there', (from, to) => {
    open(from);
    expect(screen.getByText('This screen moved to the Communications console. Taking you there…')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open it in the Communications console' })).toHaveAttribute(
      'href',
      `${communicationsUrl}${to}`,
    );
    expect(replace).toHaveBeenCalledWith(`${communicationsUrl}${to}`);
  });
});
