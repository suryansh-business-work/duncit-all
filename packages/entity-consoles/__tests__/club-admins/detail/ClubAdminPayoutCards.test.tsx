import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ClubAdminPayoutCards from '../../../src/club-admins/detail/ClubAdminPayoutCards';
import { clubAdminRecord } from '../../fixtures';

vi.mock('@duncit/verification/mui', () => ({
  RecordBankCheck: ({ source, recordId }: { source: string; recordId: string }) => <div data-testid="record-check">{`${source}:${recordId}`}</div>,
}));

const valueUnder = (label: string) => screen.getByText(label).nextElementSibling;

describe('ClubAdminPayoutCards', () => {
  it('reads the identity documents and the payout account of the record', () => {
    render(<ClubAdminPayoutCards admin={clubAdminRecord} />);
    expect(valueUnder('Aadhaar number')).toHaveTextContent('499118665246');
    expect(valueUnder('PAN number')).toHaveTextContent('ABCDE1234F');
    expect(valueUnder('Passport photo')).toHaveAttribute('href', 'https://ik.imagekit.io/duncit/club-admins/photo-42.jpg');
    expect(valueUnder('Aadhaar card image')).toHaveAttribute('href', 'https://ik.imagekit.io/duncit/club-admins/aadhaar-42.jpg');
    expect(valueUnder('PAN card image')).toHaveTextContent('—');
    expect(valueUnder('Payout method')).toHaveTextContent('IMPS');
    expect(valueUnder('Account holder')).toHaveTextContent('Kabir Sethi');
    expect(valueUnder('Account number')).toHaveTextContent('123456789012');
    expect(valueUnder('IFSC code')).toHaveTextContent('HDFC0001234');
    expect(valueUnder('UPI ID')).toHaveTextContent('—');
  });

  it('offers the ₹1 check of THIS club admin’s saved account', () => {
    render(<ClubAdminPayoutCards admin={clubAdminRecord} />);
    expect(screen.getByTestId('record-check')).toHaveTextContent(`CLUB_ADMIN:${clubAdminRecord.id}`);
  });

  it('dashes a record with no method', () => {
    render(<ClubAdminPayoutCards admin={{ ...clubAdminRecord, bank_account: { ...clubAdminRecord.bank_account, payout_method: null } }} />);
    expect(valueUnder('Payout method')).toHaveTextContent('—');
  });
});
