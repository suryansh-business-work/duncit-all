import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ClubAdminDocumentsFields from './ClubAdminDocumentsFields';
import { documentsOf, type ClubAdminDocuments } from './clubAdminDocuments';

vi.mock('@duncit/verification/mui', () => ({
  RecordBankCheck: ({ source, recordId }: { source: string; recordId: string }) => <div data-testid="record-check">{`${source}:${recordId}`}</div>,
}));
vi.mock('../../components/MediaPickerField', () => ({
  default: ({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const empty = (): ClubAdminDocuments => documentsOf({ id: 'ca1', user_id: 'u1', full_name: '', email: '', phone: '', assigned_clubs: [], status: 'DRAFT', is_active: true });

function setup(errors = {}, clubAdminId = 'ca1') {
  const onChange = vi.fn();
  render(<ClubAdminDocumentsFields value={empty()} onChange={onChange} errors={errors} clubAdminId={clubAdminId} />);
  return onChange;
}

describe('ClubAdminDocumentsFields', () => {
  it('writes each document field into the value', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Aadhar number'), { target: { value: '499118665246' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ aadhar_number: '499118665246' }));
    fireEvent.change(screen.getByLabelText('PAN number'), { target: { value: 'ABCDE1234F' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ pan_number: 'ABCDE1234F' }));
    fireEvent.change(screen.getByLabelText('Aadhaar card image'), { target: { value: 'a' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ aadhar_image_url: 'a' }));
    fireEvent.change(screen.getByLabelText('PAN card image'), { target: { value: 'p' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ pan_image_url: 'p' }));
    fireEvent.change(screen.getByLabelText('Passport photo'), { target: { value: 's' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ passport_photo_url: 's' }));
  });

  it('writes the payout account through the shared bank section', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText(/Account holder name/i), { target: { value: 'Asha Rao' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ bank_account: expect.objectContaining({ account_holder_name: 'Asha Rao' }) }));
  });

  it('says what is wrong with a number or the account', () => {
    setup({ aadhar_number: true, pan_number: true, bank_account: 'IFSC must use format ABCD0123456' });
    expect(screen.getByText('Aadhaar must be 12 digits')).toBeInTheDocument();
    expect(screen.getByText('PAN must look like ABCDE1234F')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('IFSC must use format ABCD0123456');
  });

  it('asks for another ID document in place of Aadhaar', () => {
    setup();
    expect(screen.getByRole('note')).toHaveTextContent('Try to take another ID document instead of Aadhaar');
  });

  it('switches an ID document on, and shows the problem with its number', () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole('switch', { name: 'Collect Voter ID' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ id_documents: [{ kind: 'VOTER_ID', number: '', image_url: '' }] }));

    const withVoter = { ...empty(), id_documents: [{ kind: 'VOTER_ID' as const, number: '12', image_url: '' }] };
    render(<ClubAdminDocumentsFields value={withVoter} onChange={onChange} errors={{ id_documents: { VOTER_ID: 'invalid' } }} clubAdminId="ca1" />);
    expect(screen.getByLabelText(/Voter ID number/)).toHaveValue('12');
    expect(screen.getByText('This number does not match the document format')).toBeInTheDocument();
  });

  it('shows the hint under a switched-on document with nothing wrong', () => {
    const withPassport = { ...empty(), id_documents: [{ kind: 'PASSPORT' as const, number: 'K1234567', image_url: '' }] };
    render(<ClubAdminDocumentsFields value={withPassport} onChange={vi.fn()} errors={{}} clubAdminId="ca1" />);
    expect(screen.getByText('A letter and 7 digits, e.g. K1234567')).toBeInTheDocument();
  });

  it('offers the ₹1 check of the saved account only once the record exists', () => {
    setup({}, 'ca1');
    expect(screen.getByTestId('record-check')).toHaveTextContent('CLUB_ADMIN:ca1');
  });

  it('offers no check for a record that does not exist yet', () => {
    setup({}, '');
    expect(screen.queryByTestId('record-check')).not.toBeInTheDocument();
  });
});
