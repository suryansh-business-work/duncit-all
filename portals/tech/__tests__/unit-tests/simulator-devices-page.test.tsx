import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { device, holds, refusal, type } from '../mocks/simulator-admin.mock';

const spies = vi.hoisted(() => ({ client: { query: vi.fn() } }));
vi.mock('@apollo/client/react', async (io) => ({ ...(await (await import('../mocks/ops')).apolloOpsFactory(io)), useApolloClient: () => spies.client }));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import DevicesPage from '../../src/pages/app-web-simulator/devices';
import DevicePreview from '../../src/pages/app-web-simulator/devices/DevicePreview';
import { buildDeviceColumns } from '../../src/pages/app-web-simulator/devices/columns';
import { deviceSchema, toDeviceForm, BLANK_DEVICE, type DeviceMessages } from '../../src/pages/app-web-simulator/devices/device';

const MANAGE = 'simulator.settings.manage';
const CREATE = 'TechSimulatorAdminCreateDevice';
const UPDATE = 'TechSimulatorAdminUpdateDevice';
const DUPLICATE = 'TechSimulatorAdminDuplicateDevice';
const ARCHIVE = 'TechSimulatorAdminSetDeviceArchived';

const rowOf = (id: string) => screen.findByTestId(`tech-simulator-devices-row-${id}`);
const loads = () => spies.client.query.mock.calls.length;

async function pick(id: string, action: string) {
  fireEvent.click(within(await rowOf(id)).getByTestId('row-actions-menu'));
  fireEvent.click(await screen.findByTestId(`row-actions-menu-${action}`));
}

beforeEach(() => {
  resetOps();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  spies.client.query.mockReset();
  spies.client.query.mockImplementation(async () => ({ data: { simulatorDevicesTable: { rows: ops.tableRows, total: ops.tableRows.length } } }));
  ops.tableRows = [device(), device({ id: 'dev-2', key: 'old-tab', name: 'Old tab', category: 'TABLET', frame: 'TABLET', is_system: false, archived: true })];
});

describe('the device list', () => {
  it('shows sizes, the emulation note and the state of each device', async () => {
    holds('simulator.view');
    renderWithProviders(<DevicesPage />);
    const row = within(await rowOf('dev-1'));
    expect(row.getByText('Pixel 9')).toBeInTheDocument();
    expect(row.getByText('412 × 924')).toBeInTheDocument();
    expect(row.getByText('1070 × 2402')).toBeInTheDocument();
    expect(row.getByText('Built in')).toBeInTheDocument();
    expect(row.getByText('In use')).toBeInTheDocument();
    const old = within(await rowOf('dev-2'));
    expect(old.getByText('Archived')).toBeInTheDocument();
    expect(old.queryByText('Built in')).not.toBeInTheDocument();
    expect(screen.getByText(/not native iOS or Android emulators/)).toBeInTheDocument();
  });

  it('gives somebody who may only look no way to change a device', async () => {
    holds('simulator.view');
    renderWithProviders(<DevicesPage />);
    expect(within(await rowOf('dev-1')).queryByTestId('row-actions-menu')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add device' })).not.toBeInTheDocument();
  });

  it('names the network of a device in its hidden column', () => {
    const column = buildDeviceColumns((key) => key, null).find((entry) => entry.field === 'network_profile');
    expect(column?.hide).toBe(true);
    expect(column?.valueGetter?.(device({ network_profile: 'SLOW_3G' }))).toBe('simulator.network.slow3g');
    const state = buildDeviceColumns((key) => key, null).find((entry) => entry.field === 'archived');
    expect([device(), device({ archived: true })].map((row) => state?.valueGetter?.(row))).toEqual(['simulatorAdmin.devices.inUse', 'simulatorAdmin.devices.archived']);
  });
});

describe('row actions', () => {
  beforeEach(() => holds(MANAGE));

  it('duplicates a device and reads the list again', async () => {
    renderWithProviders(<DevicesPage />);
    await rowOf('dev-1');
    const before = loads();
    await pick('dev-1', 'duplicate');
    await waitFor(() => expect(mutation(DUPLICATE)).toHaveBeenCalledWith({ variables: { id: 'dev-1' } }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Device duplicated.'));
    await waitFor(() => expect(loads()).toBeGreaterThan(before));
  });

  it('says why a duplicate was refused and does not reload', async () => {
    ops.mut[DUPLICATE] = vi.fn().mockRejectedValue(refusal('Too many copies'));
    renderWithProviders(<DevicesPage />);
    await rowOf('dev-1');
    const before = loads();
    await pick('dev-1', 'duplicate');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Too many copies'));
    expect(loads()).toBe(before);
  });

  it('archives only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<DevicesPage />);
    await pick('dev-1', 'archive');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true, message: expect.stringContaining('Pixel 9') })));
    expect(mutation(ARCHIVE)).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('row-actions-menu-archive')).not.toBeInTheDocument());
    await pick('dev-1', 'archive');
    await waitFor(() => expect(mutation(ARCHIVE)).toHaveBeenCalledWith({ variables: { id: 'dev-1', archived: true } }));
  });

  it('unarchives without asking, and reports a refusal', async () => {
    ops.mut[ARCHIVE] = vi.fn().mockRejectedValue(refusal('Device not found'));
    renderWithProviders(<DevicesPage />);
    await pick('dev-2', 'unarchive');
    await waitFor(() => expect(ops.mut[ARCHIVE]).toHaveBeenCalledWith({ variables: { id: 'dev-2', archived: false } }));
    expect(ops.confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Device not found'));
  });
});

describe('the device form', () => {
  beforeEach(() => holds(MANAGE));
  const field = (name: RegExp) => within(screen.getByRole('dialog')).getByLabelText(name);
  const save = () => fireEvent.click(within(screen.getByRole('dialog')).getByTestId('form-actions-row-submit'));

  it('creates a device with whole numbers, and draws what is typed', async () => {
    renderWithProviders(<DevicesPage />);
    await rowOf('dev-1');
    fireEvent.click(screen.getByRole('button', { name: 'Add device' }));
    await screen.findByRole('dialog', { name: 'Add a device' });
    type(field(/^Name/), 'My phone');
    type(field(/^Key/), 'My-Phone');
    type(field(/^Width/), '360');
    expect(within(screen.getByRole('dialog')).getByText('Viewport 360 × 844 CSS pixels')).toBeInTheDocument();
    save();
    await waitFor(() => expect(mutation(CREATE)).toHaveBeenCalled());
    expect(mutation(CREATE).mock.calls[0][0].variables.input).toEqual({ ...BLANK_DEVICE, name: 'My phone', key: 'my-phone', width: 360 });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says what is wrong beside each field and sends nothing', async () => {
    renderWithProviders(<DevicesPage />);
    await rowOf('dev-1');
    fireEvent.click(screen.getByRole('button', { name: 'Add device' }));
    await screen.findByRole('dialog');
    type(field(/^Key/), 'no spaces!');
    type(field(/^Width/), '100');
    type(field(/^Pixel ratio/), '9');
    type(field(/^Language/), 'not a locale');
    type(field(/^Time zone/), 'Mars/Base');
    save();
    expect(await screen.findByText('Use lowercase letters, numbers and single hyphens.')).toBeInTheDocument();
    expect(screen.getByText('Use 2 to 80 characters.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 240 to 3840.')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 1 to 4.')).toBeInTheDocument();
    expect(screen.getByText('Use a language code such as en-IN.')).toBeInTheDocument();
    expect(screen.getByText('Use a time zone such as Asia/Kolkata.')).toBeInTheDocument();
    expect(mutation(CREATE)).not.toHaveBeenCalled();
  });

  it('keeps the dialog when the server refuses an edit, and closes it on cancel', async () => {
    ops.mut[UPDATE] = vi.fn().mockRejectedValue(refusal('A device with that key already exists.', 'CONFLICT'));
    renderWithProviders(<DevicesPage />);
    await pick('dev-1', 'edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit device' });
    save();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('A device with that key already exists.'));
    expect(ops.mut[UPDATE].mock.calls[0][0].variables).toMatchObject({ id: 'dev-1', input: { key: 'pixel-9', scale: 2.6, frame: 'PHONE_PUNCH' } });
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cannot be dismissed while it is being saved', async () => {
    let answer: (value: unknown) => void = () => undefined;
    ops.mut[UPDATE] = vi.fn(() => new Promise((resolve) => (answer = resolve)));
    renderWithProviders(<DevicesPage />);
    await pick('dev-1', 'edit');
    const dialog = await screen.findByRole('dialog');
    save();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    answer({ data: {} });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('device values', () => {
  const m = { key: 'key', locale: 'locale', timezone: 'zone', scale: 'scale', between: () => 'between', length: () => 'length' } as unknown as DeviceMessages;

  it('falls back on a kind or frame this build does not know', () => {
    const form = toDeviceForm(device({ category: 'WATCH', frame: 'ROUND' }));
    expect(form).toMatchObject({ category: 'CUSTOM', frame: 'NONE' });
  });

  it('refuses an empty language or time zone', () => {
    const { error } = deviceSchema(m).safeParse({ ...BLANK_DEVICE, key: 'ok-key', name: 'Ok', locale: '', timezone: '' });
    expect(error?.issues.map((issue) => issue.message)).toEqual(['locale', 'zone']);
  });
});

describe('the drawing', () => {
  it.each([
    ['PHONE_ISLAND', 'device-cutout'],
    ['FOLDABLE', 'device-fold'],
    ['LAPTOP', 'device-base'],
  ])('draws what makes a %s recognisable', (frame, part) => {
    renderWithProviders(<DevicePreview width={400} height={800} frame={frame} />);
    expect(screen.getByTestId(part)).toBeInTheDocument();
  });

  it('draws a plain screen for a frame it does not know, even without a size', () => {
    renderWithProviders(<DevicePreview width={0} height={0} frame="ROUND" />);
    expect(screen.getByTestId('device-preview')).toBeInTheDocument();
    ['device-cutout', 'device-fold', 'device-base'].forEach((part) => expect(screen.queryByTestId(part)).not.toBeInTheDocument());
  });
});
