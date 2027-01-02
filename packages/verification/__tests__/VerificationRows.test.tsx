import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import VerificationRows from '../src/mui/VerificationRows';
import VerificationCardShell from '../src/mui/VerificationCardShell';
import { CardOpenContext } from '../src/mui/appearance';
import type { Verification } from '../src/types';

const row = (type: Verification['type'], status: Verification['status']): Verification => ({
  type,
  status,
  document_url: null,
  reject_reason: null,
  address: null,
});

describe('VerificationRows', () => {
  it('marks where each check stands and opens the one pressed', () => {
    const onSelect = vi.fn();
    render(
      <VerificationRows
        items={[
          row('IDENTITY', 'APPROVED'),
          row('ADDRESS', 'PENDING'),
          row('PAN', 'REJECTED'),
          { ...row('BANK_ACCOUNT', 'NOT_SUBMITTED'), bank: null },
        ]}
        onSelect={onSelect}
      />,
    );
    const mark = (type: string, icon: string) =>
      expect(screen.getByTestId(`verification-row-${type}`).querySelector(`[data-testid="${icon}"]`)).not.toBeNull();
    mark('IDENTITY', 'CheckCircleIcon');
    mark('ADDRESS', 'ScheduleIcon');
    mark('PAN', 'ErrorIcon');
    mark('BANK_ACCOUNT', 'ChevronRightIcon');
    fireEvent.click(screen.getByTestId('verification-row-ADDRESS'));
    expect(onSelect).toHaveBeenCalledWith('ADDRESS');
  });

  it("starts a verified card open on the check's own page", () => {
    render(
      <CardOpenContext.Provider value>
        <VerificationCardShell item={row('IDENTITY', 'APPROVED')}>body</VerificationCardShell>
      </CardOpenContext.Provider>,
    );
    expect(screen.getByRole('button', { name: /identity/i })).toHaveAttribute('aria-expanded', 'true');
  });
});
