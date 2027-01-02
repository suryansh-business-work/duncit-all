import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderConsole } from './harness';

vi.mock('@duncit/app-settings', async (original) => {
  const dates = { formatDate: (d: Date) => new Date(d).toISOString().slice(0, 10), formatDateTime: (d: Date | string) => new Date(d).toISOString() };
  return { ...(await original<object>()), useDateFormat: () => dates };
});
const notify = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (original) => ({ ...(await original<object>()), ...notify }));

import { appConfig } from '../../src/config/app-config';
import ComplaintsPage from '../../src/pages/legal/ComplaintsPage';
import LegalDetailsPage from '../../src/pages/legal/LegalDetailsPage';
import { isGrievanceOverdue } from '@duncit/utils';

const complaint = {
  __typename: 'StoreGrievance',
  id: 'c1',
  grievance_no: 'SGR-000001',
  category: 'DELIVERY',
  order_no: 'ord_1',
  name: 'Aarav',
  email: 'aarav@example.test',
  phone: '9876543210',
  subject: 'Parcel never came',
  description: 'It has been two weeks.',
  status: 'RECEIVED',
  resolution: '',
  handled_by_name: '',
  acknowledged_at: '2020-01-01T00:00:00.000Z',
  redress_due_at: '2020-01-29T00:00:00.000Z',
  resolved_at: null,
  created_at: '2020-01-01T00:00:00.000Z',
  history: [
    { __typename: 'StoreGrievanceEvent', status: 'RECEIVED', note: '', by_name: '', at: '2020-01-01T00:00:00.000Z' },
    { __typename: 'StoreGrievanceEvent', status: 'IN_REVIEW', note: 'Asked the courier', by_name: 'Neha', at: '2020-01-02T00:00:00.000Z' },
  ],
};
const page = (rows: object[]) => ({ storeGrievancesTable: { __typename: 'P', total: rows.length, rows } });
const stats = (overdue: number) => ({ storeGrievanceStats: { __typename: 'S', total: 2, overdue, by_status: [] } });
const second = { ...complaint, id: 'c2', grievance_no: 'SGR-000002', subject: 'On time', order_no: '', acknowledged_at: null, redress_due_at: '2999-01-01T00:00:00.000Z', history: [] };

describe('complaints and disputes', () => {
  it('has its own Legal group in the side nav, with the policies in it', () => {
    const legal = appConfig.nav.find((item) => item.labelKey === 'ecommPortal.nav.legal');
    expect(legal && 'children' in legal && legal.children?.map((child) => child.to)).toEqual(['/legal/complaints', '/legal/details', '/pages']);
  });

  it('counts a complaint late only while it is open', () => {
    expect(isGrievanceOverdue({ status: 'IN_REVIEW', redress_due_at: complaint.redress_due_at })).toBe(true);
    expect(isGrievanceOverdue({ status: 'RESOLVED', redress_due_at: complaint.redress_due_at })).toBe(false);
  });

  it('flags late ones, asks for a reason before closing, then emails the answer', async () => {
    renderConsole(<ComplaintsPage />, {
      StoreGrievancesTable: page([complaint, second]),
      StoreGrievanceStats: stats(1),
      StoreUpdateGrievance: { storeUpdateGrievance: { ...complaint, status: 'RESOLVED' } },
    });
    expect(await screen.findByText('ecommPortal.complaints.overdueAlert')).toBeTruthy();
    expect(await screen.findByText('ecommPortal.complaints.overdueOn')).toBeTruthy();
    expect(screen.getByText('2999-01-01')).toBeTruthy();

    fireEvent.click(screen.getByText('Parcel never came'));
    expect(await screen.findByText('It has been two weeks.')).toBeTruthy();
    const steps = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(steps[0]).toContain('Asked the courier');
    expect(steps[0]).toContain('Neha');

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /status/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'ecommPortal.complaints.status.resolved' }));
    expect(await screen.findByText('ecommPortal.complaints.willEmail')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    expect(await screen.findByText('shell.legalDetails.reasonRequired')).toBeTruthy();
    expect(notify.notifySuccess).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/complaints\.answer/), { target: { value: 'Replacement sent.' } });
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(notify.notifySuccess).toHaveBeenCalledWith('ecommPortal.common.saved'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says when a complaint has no order and was never acknowledged, and keeps the answer when saving fails', async () => {
    renderConsole(<ComplaintsPage />, {
      StoreGrievancesTable: page([second]),
      StoreGrievanceStats: stats(0),
      StoreUpdateGrievance: new Error('offline'),
    });
    fireEvent.click(await screen.findByText('On time'));
    expect(await screen.findByText(/complaints\.noOrder/)).toBeTruthy();
    expect(screen.getByText(/complaints\.notAcknowledged/)).toBeTruthy();
    expect(screen.queryByText('ecommPortal.complaints.overdueAlert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(notify.notifyError).toHaveBeenCalled());
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('business and officer details', () => {
  const info = (over: object) => ({
    storeLegalInfo: {
      __typename: 'StoreLegalInfo',
      legal_name: '',
      entity_type: '',
      registration_no: '',
      gstin: '',
      registered_address: '',
      business_address: '',
      support_email: '',
      support_phone: '',
      updated_at: null,
      officer: { __typename: 'StoreGrievanceOfficer', name: '', designation: '', email: '', phone: '', address: '' },
      dark_pattern_audit: { __typename: 'StoreDarkPatternAudit', audited_on: '', certified_by: '', current: false },
      ...over,
    },
  });

  it('warns about each blank record and saves the business', async () => {
    const filled = info({ legal_name: 'Sample', registered_address: '1 Test Road', support_email: 'h@s.test', support_phone: '9876543210', updated_at: '2027-01-01T00:00:00.000Z' });
    renderConsole(<LegalDetailsPage />, { StoreLegalInfo: filled, StoreSaveLegalInfo: { storeSaveLegalInfo: filled.storeLegalInfo } });
    expect(await screen.findByText('shell.legalDetails.updated')).toBeTruthy();
    // Only the officer is still missing.
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText(/field\.legal_name/), { target: { value: 'Sample Pets' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'shell.common.save' })[0]);
    await waitFor(() => expect(notify.notifySuccess).toHaveBeenCalledWith('ecommPortal.common.saved'));
  });

  it('shows nothing published as missing, and a load failure as an error', async () => {
    const { unmount } = renderConsole(<LegalDetailsPage />, { StoreLegalInfo: info({}) });
    expect(await screen.findAllByRole('alert')).toHaveLength(2);
    unmount();
    renderConsole(<LegalDetailsPage />, { StoreLegalInfo: new Error('offline') });
    expect((await screen.findByRole('alert')).textContent).toContain('offline');
  });
});

describe('dark-pattern self-audit certificate', () => {
  const answer = (audit: object) => ({
    storeLegalInfo: {
      __typename: 'StoreLegalInfo',
      legal_name: '',
      entity_type: '',
      registration_no: '',
      gstin: '',
      registered_address: '',
      business_address: '',
      support_email: '',
      support_phone: '',
      updated_at: null,
      officer: { __typename: 'StoreGrievanceOfficer', name: '', designation: '', email: '', phone: '', address: '' },
      dark_pattern_audit: { __typename: 'StoreDarkPatternAudit', audited_on: '', certified_by: '', current: false, ...audit },
    },
  });
  const publish = () => fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.legalDetails.auditSave' }));

  it('asks for the day and the signer before publishing', async () => {
    const { asked } = renderConsole(<LegalDetailsPage />, { StoreLegalInfo: answer({}) });
    await screen.findByTestId('audit-certificate-form');
    publish();
    expect(await screen.findByText('ecommPortal.legalDetails.auditNeededDate')).toBeTruthy();
    expect(screen.getByText('ecommPortal.legalDetails.auditNeededName')).toBeTruthy();
    expect(asked('StoreSaveDarkPatternAudit')).toHaveLength(0);
  });

  it('publishes the saved day with the signer, as a plain date', async () => {
    const saved = answer({ audited_on: '2026-12-30', certified_by: 'Old Signer', current: true });
    const { asked } = renderConsole(<LegalDetailsPage />, {
      StoreLegalInfo: saved,
      StoreSaveDarkPatternAudit: { storeSaveDarkPatternAudit: saved.storeLegalInfo },
    });
    expect(await screen.findByText('ecommPortal.legalDetails.auditCurrent')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/legalDetails\.certifiedBy/), { target: { value: '  Asha Rao, Director ' } });
    publish();
    await waitFor(() => expect(notify.notifySuccess).toHaveBeenCalledWith('ecommPortal.legalDetails.auditSaved'));
    expect(asked('StoreSaveDarkPatternAudit')[0]).toEqual({ input: { audited_on: '2026-12-30', certified_by: 'Asha Rao, Director' } });
  });

  it('warns when the audit is over a year old, and keeps the form when saving fails', async () => {
    renderConsole(<LegalDetailsPage />, {
      StoreLegalInfo: answer({ audited_on: '2025-01-01', certified_by: 'Old Signer' }),
      StoreSaveDarkPatternAudit: new Error('offline'),
    });
    expect(await screen.findByText('ecommPortal.legalDetails.auditExpired')).toBeTruthy();
    publish();
    await waitFor(() => expect(notify.notifyError).toHaveBeenCalled());
    expect(screen.getByTestId('audit-certificate-form')).toBeTruthy();
  });
});
