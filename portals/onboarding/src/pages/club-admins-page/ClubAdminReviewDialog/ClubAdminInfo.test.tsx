import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ClubAdminInfo from './ClubAdminInfo';
import type { ClubAdminRow } from '../queries';

vi.mock('@duncit/verification/mui', () => ({
  RecordBankCheck: ({ source, recordId }: { source: string; recordId: string }) => <div data-testid="record-check">{`${source}:${recordId}`}</div>,
}));

const admin: ClubAdminRow = {
  id: 'ca1',
  user_id: 'u1',
  full_name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '9876543210',
  assigned_clubs: [{ id: 'c1', club_name: 'Alpha' }],
  status: 'APPROVED',
  is_active: true,
  aadhar_number: '499118665246',
  pan_number: 'ABCDE1234F',
  aadhar_image_url: 'https://cdn.duncit.com/a.png',
  pan_image_url: 'https://cdn.duncit.com/p.png',
  passport_photo_url: 'https://cdn.duncit.com/s.png',
  bank_account: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' },
};

describe('ClubAdminInfo', () => {
  it('shows the identity numbers, the account holder and method, the card images, and the ₹1 check', () => {
    render(<ClubAdminInfo active={admin} />);
    expect(screen.getByText('499118665246')).toBeInTheDocument();
    expect(screen.getByText('ABCDE1234F')).toBeInTheDocument();
    expect(screen.getByText('IMPS')).toBeInTheDocument();
    expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('img')).toHaveLength(3);
    expect(screen.getByTestId('record-check')).toHaveTextContent('CLUB_ADMIN:ca1');
  });

  it('dashes a record with no documents and no account', () => {
    render(<ClubAdminInfo active={{ ...admin, aadhar_number: null, pan_number: null, aadhar_image_url: null, pan_image_url: null, passport_photo_url: null, bank_account: null }} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText('499118665246')).not.toBeInTheDocument();
  });
});
