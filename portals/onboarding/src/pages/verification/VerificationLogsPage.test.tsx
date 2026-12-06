import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import VerificationLogsPage from './VerificationLogsPage';

// The table is @duncit/verification's own (tested there): here, only that the
// page mounts everyone's trail under its heading.
vi.mock('@duncit/verification/logs', () => ({
  VerificationLogsTable: ({ tableId, userId }: { tableId: string; userId?: string }) => (
    <output data-testid="logs-table">{`${tableId}:${userId ?? 'everyone'}`}</output>
  ),
}));

describe('VerificationLogsPage', () => {
  it('titles the page and shows everyone’s verification trail', () => {
    render(<VerificationLogsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Verification Logs' })).toBeInTheDocument();
    expect(screen.getByTestId('logs-table')).toHaveTextContent('onboarding-verification-logs:everyone');
  });
});
