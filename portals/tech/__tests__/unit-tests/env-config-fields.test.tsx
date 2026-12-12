import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import EnvEntryForm from '../../src/pages/environment/env-entry/env-entry.form';
import { APP_TAB_PARAM } from '../../src/pages/environment/env-entry/EnvConfigFields';
import { makeEnvCategoryDef, makeEnvFieldDef } from '../mocks/env-entry.mock';

const v = (required = false) => ({ type: 'text', required });

/** Google Play as the registry shapes it: a shared key, then each app's own fields under its tab. */
const playDef = makeEnvCategoryDef({
  category: 'GOOGLE_PLAY',
  label: 'Google Play',
  fields: [
    makeEnvFieldDef({ name: 'service_account_json', label: 'Service Account Key', validation: v() }),
    makeEnvFieldDef({ name: 'package_name', label: 'Package Name', tab: 'Duncit', validation: v() }),
    makeEnvFieldDef({ name: 'crm_package_name', label: 'Duncit CRM Package Name', tab: 'Duncit CRM', validation: v(true) }),
    makeEnvFieldDef({ name: 'crm_service_account_json', label: 'Duncit CRM Service Account Key', tab: 'Duncit CRM', validation: v() }),
    makeEnvFieldDef({ name: 'reports_bucket', label: 'Reports Bucket', tab: null, validation: v() }),
  ],
});

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

const renderForm = (url = '/environment', onSubmit = vi.fn()) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <EnvEntryForm open def={playDef} initial={null} onSubmit={onSubmit} onClose={vi.fn()} />
      <Search />
    </MemoryRouter>
  );

// A required field's label ends in a thin space and "*".
const input = (label: string) => screen.queryByLabelText((text) => text.replace(/\s*\*$/, '') === label, { selector: 'input' });

describe('EnvConfigFields — app tabs in the Google Play / App Store Connect forms', () => {
  it('puts the shared fields above the tabs and shows only the open app tab', () => {
    renderForm();
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Duncit', 'Duncit CRM']);
    expect(input('Service Account Key')).not.toBeNull();
    expect(input('Reports Bucket')).not.toBeNull();
    expect(input('Package Name')).not.toBeNull();
    expect(input('Duncit CRM Package Name')).toBeNull();
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'env-app-tab-Duncit');
  });

  it('keeps the chosen app tab in the URL under its own key', () => {
    renderForm();
    fireEvent.click(screen.getByRole('tab', { name: 'Duncit CRM' }));
    expect(screen.getByTestId('search').textContent).toBe(`?${APP_TAB_PARAM}=Duncit+CRM`);
    expect(input('Duncit CRM Package Name')).not.toBeNull();
    expect(input('Package Name')).toBeNull();
  });

  it('opens on the tab a link names, and keeps values typed on another tab', () => {
    renderForm(`/environment?${APP_TAB_PARAM}=Duncit+CRM`);
    fireEvent.change(input('Duncit CRM Package Name') as HTMLInputElement, { target: { value: 'com.duncit.crm' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Duncit' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Duncit CRM' }));
    expect((input('Duncit CRM Package Name') as HTMLInputElement).value).toBe('com.duncit.crm');
  });

  it('opens the tab holding the field that stopped a save, and marks it', async () => {
    const onSubmit = vi.fn();
    renderForm('/environment', onSubmit);
    fireEvent.change(screen.getByLabelText(/Name/, { selector: 'input[name="name"]' }), { target: { value: 'Play' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe(`?${APP_TAB_PARAM}=Duncit+CRM`));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Duncit CRM Package Name is required')).toBeDefined();
    const crmTab = screen.getByRole('tab', { name: /Duncit CRM/ });
    expect(within(crmTab).getByTitle('Something on this tab needs fixing')).toBeDefined();
    expect(within(screen.getByRole('tab', { name: 'Duncit' })).queryByTitle('Something on this tab needs fixing')).toBeNull();
  });

  it('stays on the open tab when the field that stopped the save is on it', async () => {
    renderForm(`/environment?${APP_TAB_PARAM}=Duncit+CRM`);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Duncit CRM Package Name is required');
    expect(screen.getByTestId('search').textContent).toBe(`?${APP_TAB_PARAM}=Duncit+CRM`);
  });

  it('saves values from every tab, and a save with nothing to fix leaves the tab alone', async () => {
    const onSubmit = vi.fn();
    renderForm(`/environment?${APP_TAB_PARAM}=Duncit+CRM`, onSubmit);
    fireEvent.change(screen.getByLabelText(/Name/, { selector: 'input[name="name"]' }), { target: { value: 'Play' } });
    fireEvent.change(input('Duncit CRM Package Name') as HTMLInputElement, { target: { value: 'com.duncit.crm' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Duncit' }));
    fireEvent.change(input('Package Name') as HTMLInputElement, { target: { value: 'com.duncit.mobile' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].config).toMatchObject({ package_name: 'com.duncit.mobile', crm_package_name: 'com.duncit.crm' });
    expect(screen.getByTestId('search').textContent).toBe(`?${APP_TAB_PARAM}=Duncit`);
  });

  it('shows no tab strip for a category whose fields all apps share', () => {
    render(
      <MemoryRouter>
        <EnvEntryForm open def={makeEnvCategoryDef()} initial={null} onSubmit={vi.fn()} onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.queryByRole('tab')).toBeNull();
    expect(input('Host')).not.toBeNull();
  });
});
