import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderForm } from '../../../src/venues/editor/__tests__/harness';
import DocumentsPayoutSection from '../../../src/club-admins/editor/DocumentsPayoutSection';
import { blankClubAdminValues, type ClubAdminFormValues } from '../../../src/club-admins/editor/types';

vi.mock('@duncit/verification/mui', () => ({
  RecordBankCheck: ({ source, recordId }: { source: string; recordId: string }) => <div data-testid="record-check">{`${source}:${recordId}`}</div>,
}));

const mount = (clubAdminId: string, onPick = vi.fn().mockResolvedValue('https://cdn.duncit.com/new.png')) =>
  renderForm<ClubAdminFormValues>(blankClubAdminValues, ({ control }) => (
    <DocumentsPayoutSection control={control} clubAdminId={clubAdminId} onPick={onPick} />
  ));

describe('Club admin DocumentsPayoutSection', () => {
  it('writes the identity numbers into the form', () => {
    const { form } = mount('');
    fireEvent.change(screen.getByRole('textbox', { name: /Aadhaar number/ }), { target: { value: '499118665246' } });
    fireEvent.change(screen.getByRole('textbox', { name: /PAN number/ }), { target: { value: 'ABCDE1234F' } });
    expect(form().getValues('aadhar_number')).toBe('499118665246');
    expect(form().getValues('pan_number')).toBe('ABCDE1234F');
  });

  it('uploads each document into its own folder', async () => {
    const onPick = vi.fn().mockResolvedValue('https://cdn.duncit.com/new.png');
    const { form } = mount('', onPick);
    const uploads = screen.getAllByRole('button', { name: /Upload/ });
    expect(uploads).toHaveLength(3);
    for (const button of uploads) fireEvent.click(button);
    await waitFor(() => expect(form().getValues('passport_photo_url')).toBe('https://cdn.duncit.com/new.png'));
    expect(onPick.mock.calls.map(([folder]) => folder)).toEqual(['/club-admins/docs', '/club-admins/docs', '/club-admins/photo']);
    expect(form().getValues('aadhar_image_url')).toBe('https://cdn.duncit.com/new.png');
    expect(form().getValues('pan_image_url')).toBe('https://cdn.duncit.com/new.png');
  });

  it('asks to save first while appointing — there is no saved account to check yet', () => {
    mount('');
    expect(screen.getByText('Save the record first, then the bank account can be checked with ₹1.')).toBeInTheDocument();
    expect(screen.queryByTestId('record-check')).not.toBeInTheDocument();
  });

  it('offers the ₹1 check of the saved account once the record exists', () => {
    mount('ca1');
    expect(screen.getByTestId('record-check')).toHaveTextContent('CLUB_ADMIN:ca1');
    expect(screen.queryByText(/Save the record first/)).not.toBeInTheDocument();
  });
});
