import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import UserVerificationTab from '../UserVerificationTab';
import { renderWithProviders } from './testkit';

// Both halves are tested where they live; here, only that the tab shows this
// person's rows and this person's trail.
vi.mock('../UserVerificationsSection', () => ({
  default: ({ userId }: { userId: string }) => <output data-testid="rows">{userId}</output>,
}));
vi.mock('@duncit/verification/logs', () => ({
  VerificationLogsTable: ({ userId, tableId }: { userId: string; tableId: string }) => (
    <output data-testid="trail">{`${tableId}:${userId}`}</output>
  ),
}));

describe('UserVerificationTab', () => {
  it('shows the rows to review, then this person’s verification trail', () => {
    renderWithProviders(<UserVerificationTab userId="u-42" />);
    expect(screen.getByTestId('rows')).toHaveTextContent('u-42');
    expect(screen.getByText('Verification log')).toBeInTheDocument();
    expect(screen.getByTestId('trail')).toHaveTextContent('admin-user-verification-logs:u-42');
  });
});
