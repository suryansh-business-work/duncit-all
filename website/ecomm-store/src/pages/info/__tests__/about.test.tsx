// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';

import { SETTINGS, section, sectionItem } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';

setUpStoreApp();

const words = { EcommStoreSettings: { storeSettings: { ...SETTINGS, about_html: '<p>Less scrolling.</p>' } } };

describe('the About page', () => {
  it('says the store’s words, then the operator’s bands, then the five roles to book a call for', async () => {
    const { asked } = await openStore('/pages/about', { ...words, EcommStorePageSections: { storePageSections: [section('FAQS', { title: 'Good to know', items: [sectionItem('q', { title: 'Can I return it?', subtitle: 'Yes.' })] })] } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('About us');
    expect(screen.getByText('Less scrolling.')).toBeTruthy();
    expect(await screen.findByText('Can I return it?')).toBeTruthy();
    expect(asked('EcommStorePageSections')).toEqual([{ page: 'ABOUT' }]);
    const roles = within(screen.getByTestId('onboarding-meeting')).getAllByRole('link');
    expect(roles).toHaveLength(5);
    for (const link of roles) expect(link.getAttribute('target')).toBe('_blank');
  });

  it('still says the store’s words when the bands cannot load', async () => {
    await openStore('/pages/about', { ...words, EcommStorePageSections: () => { throw new Error('down'); } });
    expect(await screen.findByText('Less scrolling.')).toBeTruthy();
    expect(screen.getByTestId('onboarding-meeting')).toBeTruthy();
  });
});
