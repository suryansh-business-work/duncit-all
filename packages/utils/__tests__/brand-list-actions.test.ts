import { describe, expect, it } from 'vitest';

import { brandChangeDialog, brandPortalPath, pendingBrandChange } from '../src/brand-list-actions';

/** Echoes the key and its vars, so a test can see exactly what was asked for. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key;

const NAMED = '{"name":"Pawsome","brand":"Pawsome"}';

describe('brandPortalPath', () => {
  it('opens the setup wizard, its integrations step, products and settings on the Partner app', () => {
    expect(brandPortalPath({ id: 'b1' }, 'setup')).toBe('/ecomm-brand/b1/edit');
    expect(brandPortalPath({ id: 'b1' }, 'integrations')).toBe('/ecomm-brand/b1/edit?step=integration');
    expect(brandPortalPath({ id: 'b1' }, 'products')).toBe('/ecomm-brand/b1/products');
    expect(brandPortalPath({ id: 'b1' }, 'settings')).toBe('/ecomm-brand/b1/settings');
  });
});

describe('pendingBrandChange', () => {
  const brand = { id: 'b1' };
  const request = { id: 'r1' };

  it('waits on a pause or a delete with the brand alone, whatever request is open', () => {
    expect(pendingBrandChange('pause', brand, null)).toEqual({ kind: 'pause', brand });
    expect(pendingBrandChange('delete', brand, request)).toEqual({ kind: 'delete', brand });
  });

  it('waits on a withdrawal with the open request', () => {
    expect(pendingBrandChange('withdraw-deletion', brand, request)).toEqual({ kind: 'withdraw', brand, request });
  });

  it('asks nothing when the request closed after the menu opened', () => {
    expect(pendingBrandChange('withdraw-deletion', brand, null)).toBeNull();
  });
});

describe('brandChangeDialog', () => {
  it('asks to withdraw a deletion request without warning red', () => {
    expect(brandChangeDialog(t, { kind: 'withdraw', brand: {} }, 'Pawsome')).toEqual({
      title: `partners.deletionRequest.withdrawTitle ${NAMED}`,
      message: `partners.deletionRequest.withdrawBody ${NAMED}`,
      confirmLabel: 'partners.deletionRequest.withdrawAction',
      destructive: false,
    });
  });

  it('asks to delete a brand in setup as a destructive action', () => {
    expect(brandChangeDialog(t, { kind: 'delete', brand: { is_active: true } }, 'Pawsome')).toEqual({
      title: `partners.brandWizard.danger.deleteConfirmTitle ${NAMED}`,
      message: `partners.brandWizard.danger.deleteConfirmBody ${NAMED}`,
      confirmLabel: 'shell.common.delete',
      destructive: true,
    });
  });

  it('asks to pause a live brand, including one whose active flag is not loaded', () => {
    const pause = {
      title: `partners.ecommBrandPage.pauseTitle ${NAMED}`,
      message: `partners.ecommBrandPage.pauseBody ${NAMED}`,
      confirmLabel: 'partners.ecommBrandPage.pauseAction',
      destructive: false,
    };
    expect(brandChangeDialog(t, { kind: 'pause', brand: { is_active: true } }, 'Pawsome')).toEqual(pause);
    expect(brandChangeDialog(t, { kind: 'pause', brand: { is_active: null } }, 'Pawsome')).toEqual(pause);
  });

  it('asks to reactivate a paused brand', () => {
    expect(brandChangeDialog(t, { kind: 'pause', brand: { is_active: false } }, 'Pawsome')).toEqual({
      title: `partners.ecommBrandPage.reactivateTitle ${NAMED}`,
      message: `partners.ecommBrandPage.reactivateBody ${NAMED}`,
      confirmLabel: 'partners.ecommBrandPage.reactivateAction',
      destructive: false,
    });
  });
});
