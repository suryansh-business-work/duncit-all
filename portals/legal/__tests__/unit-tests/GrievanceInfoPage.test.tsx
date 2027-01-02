import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import GrievanceInfoPage from '../../src/pages/grievance/GrievanceInfoPage';
import { GRIEVANCE_OFFICER } from '../../src/graphql/grievance';
import { renderWithProviders } from '../testkit';
import {
  grievanceOfficerMock,
  makeGrievanceOfficer,
  makeLegalInfo,
  saveAuditErrorMock,
  saveAuditMock,
  saveGrievanceOfficerErrorMock,
  saveGrievanceOfficerMock,
  saveLegalInfoMock,
} from '../mocks';

vi.mock(import('@duncit/dialogs'), async (importOriginal) => ({
  ...(await importOriginal()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

/**
 * What Duncit publishes about itself: the company and its Grievance Officer,
 * two records saved by two forms.
 */
const renderPage = (mocks: MockedResponse[]) => renderWithProviders(<GrievanceInfoPage />, { mocks });
const form = async (kind: 'entity' | 'officer') => within(await screen.findByTestId(`legal-${kind}-form`));

beforeEach(() => {
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('GrievanceInfoPage', () => {
  it('shows both published records and when the officer last changed', async () => {
    renderPage([grievanceOfficerMock()]);
    const officer = await form('officer');
    expect(officer.getByDisplayValue('Priya Sharma')).toBeInTheDocument();
    expect(officer.getByText(/^Last updated /)).toBeInTheDocument();
    expect(officer.queryByRole('alert')).not.toBeInTheDocument();
    expect(officer.getByRole('button', { name: 'Save' })).toBeDisabled();
    const company = await form('entity');
    expect(company.getByDisplayValue('Example Events Company')).toBeInTheDocument();
    expect(company.queryByText(/^Last updated /)).not.toBeInTheDocument();
  });

  it('names what is not published yet', async () => {
    const blank = makeGrievanceOfficer({ name: '', email: '', phone: '', updated_at: null });
    renderPage([grievanceOfficerMock(blank, makeLegalInfo({ legal_name: '' }))]);
    expect((await form('officer')).getByRole('alert')).toHaveTextContent('Officer’s name, Email, Phone');
    expect((await form('entity')).getByRole('alert')).toHaveTextContent('Not published yet: Legal name.');
  });

  it('saves the officer and the company apart, reading them back each time', async () => {
    const officerAfter = makeGrievanceOfficer({ phone: '+91 99000 11223' });
    const companyAfter = makeLegalInfo({ registered_address: '2 Test Road' });
    renderPage([
      grievanceOfficerMock(),
      saveGrievanceOfficerMock(officerAfter),
      grievanceOfficerMock(officerAfter),
      saveLegalInfoMock(companyAfter),
      grievanceOfficerMock(officerAfter, companyAfter),
    ]);
    const officer = await form('officer');
    fireEvent.change(officer.getByDisplayValue('+91 98765 43210'), { target: { value: '+91 99000 11223' } });
    fireEvent.click(officer.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Published details updated'));
    expect(officer.getByDisplayValue('+91 99000 11223')).toBeInTheDocument();

    const company = await form('entity');
    fireEvent.change(company.getByDisplayValue('1 Test Road'), { target: { value: '2 Test Road' } });
    fireEvent.click(company.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledTimes(2));
    expect(company.getByDisplayValue('2 Test Road')).toBeInTheDocument();
  });

  it("shows the server's reason when the save is refused, keeping what was typed", async () => {
    renderPage([grievanceOfficerMock(), saveGrievanceOfficerErrorMock('Only a Legal admin can change the Grievance Officer')]);
    const officer = await form('officer');
    fireEvent.change(officer.getByDisplayValue('+91 98765 43210'), { target: { value: '+91 99000 11223' } });
    fireEvent.click(officer.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Only a Legal admin can change the Grievance Officer'));
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(officer.getByDisplayValue('+91 99000 11223')).toBeInTheDocument();
  });

  it('offers no form over details it could not read', async () => {
    renderPage([{ request: { query: GRIEVANCE_OFFICER }, result: { errors: [{ message: 'Details are late' }] } }]);
    expect(await screen.findByText('Details are late')).toBeInTheDocument();
    expect(screen.queryByTestId('legal-officer-form')).not.toBeInTheDocument();
  });
});

describe('GrievanceInfoPage, the dark-pattern self-audit', () => {
  const audited = (over: { audited_on: string; certified_by: string; current: boolean }) =>
    makeLegalInfo({ dark_pattern_audit: { __typename: 'DarkPatternAudit', ...over } });
  const audit = async () => within(await screen.findByTestId('audit-certificate-form'));
  const publish = async () => fireEvent.click((await audit()).getByRole('button', { name: 'Publish certificate' }));

  it('asks for the day and the signer before publishing', async () => {
    renderPage([grievanceOfficerMock()]);
    await publish();
    expect(await screen.findByText('Choose the day of the audit')).toBeInTheDocument();
    expect(screen.getByText('Enter who certifies it')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
    expect((await audit()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('publishes the audited day as a plain date with the trimmed signer', async () => {
    const saved = audited({ audited_on: '2026-12-30', certified_by: 'Old Signer', current: true });
    renderPage([
      grievanceOfficerMock(makeGrievanceOfficer(), saved),
      saveAuditMock({ audited_on: '2026-12-30', certified_by: 'Asha Rao, Director' }, saved),
      grievanceOfficerMock(makeGrievanceOfficer(), saved),
    ]);
    expect((await audit()).getByRole('alert')).toHaveTextContent('The apps are showing this certificate.');
    fireEvent.change((await audit()).getByLabelText(/Certified by/), { target: { value: '  Asha Rao, Director ' } });
    await publish();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Certificate published'));
  });

  it("warns about an audit over a year old and shows the server's reason when saving fails", async () => {
    const old = audited({ audited_on: '2025-01-01', certified_by: 'Old Signer', current: false });
    renderPage([grievanceOfficerMock(makeGrievanceOfficer(), old), saveAuditErrorMock('Only Legal can record the audit')]);
    expect((await audit()).getByRole('alert')).toHaveTextContent('more than a year old');
    await publish();
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Only Legal can record the audit'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});
