import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import SettingsTabForm, { ANALYTICS_TAB } from '../../src/pages/settings/settings-form';
import type { StoreSettings } from '../../src/pages/settings/queries';
import { renderConsole } from './harness';

const SETTINGS = { ga_measurement_id: '', meta_pixel_id: '' } as unknown as StoreSettings;

const openTab = (settings: StoreSettings = SETTINGS) => {
  const onSave = vi.fn(async (_input: Record<string, unknown>) => true);
  renderConsole(<SettingsTabForm spec={ANALYTICS_TAB} settings={settings} saving={false} onSave={onSave} />, {});
  return onSave;
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(new RegExp(label)), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));

describe('the Analytics tab', () => {
  it('saves both IDs, the GA one in upper case', async () => {
    const onSave = openTab();
    expect(screen.getByText('ecommPortal.settings.analyticsConsent')).toBeTruthy();
    type('ecommPortal\\.settings\\.gaId', ' g-abc1234567 ');
    type('ecommPortal\\.settings\\.pixelId', '123456789012345');
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual({ ga_measurement_id: 'G-ABC1234567', meta_pixel_id: '123456789012345' });
  });

  it('saves blank IDs, so a tag can be taken away', async () => {
    const onSave = openTab({ ga_measurement_id: 'G-ABC1234567', meta_pixel_id: '123456789012345' } as unknown as StoreSettings);
    type('ecommPortal\\.settings\\.gaId', '');
    type('ecommPortal\\.settings\\.pixelId', '');
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ga_measurement_id: '', meta_pixel_id: '' }));
  });

  it('refuses IDs of the wrong shape and saves nothing', async () => {
    const onSave = openTab();
    type('ecommPortal\\.settings\\.gaId', 'UA-1234');
    type('ecommPortal\\.settings\\.pixelId', '12ab');
    save();
    expect(await screen.findByText('ecommPortal.settings.gaInvalid')).toBeTruthy();
    expect(screen.getByText('ecommPortal.settings.pixelInvalid')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });
});
