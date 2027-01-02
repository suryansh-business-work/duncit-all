/**
 * The card frame every verification row shares. What matters here is that it
 * reads its title, chip and reject reason from the shared tables rather than
 * from literals — that is the drift the package exists to close.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CardSurfaceContext } from '../src/mui/appearance';
import VerificationCardShell from '../src/mui/VerificationCardShell';
import type { Verification } from '../src';

const row = (over: Partial<Verification> = {}): Verification => ({
  type: 'IDENTITY',
  status: 'NOT_SUBMITTED',
  document_url: null,
  reject_reason: null,
  address: null,
  ...over,
});

describe('VerificationCardShell', () => {
  it('names the type and the status from the shared catalogue', () => {
    render(<VerificationCardShell item={row()} />);
    expect(screen.getByText('Identity')).toBeInTheDocument();
    expect(screen.getByText('Not Verified')).toBeInTheDocument();
  });

  it('titles the card as a heading, read with its status, so a screen reader can jump between rows', () => {
    render(<VerificationCardShell item={row()} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Identity Not Verified' })).toBeInTheDocument();
  });

  it('reads a settled row as verified', () => {
    render(<VerificationCardShell item={row({ type: 'EMAIL', status: 'VERIFIED_BY_APP' })} />);
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Verified by the App')).toBeInTheDocument();
  });

  it('shows the reject reason on a rejected row', () => {
    render(
      <VerificationCardShell item={row({ status: 'REJECTED', reject_reason: 'Blurred scan' })} />,
    );
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.getByText('Blurred scan')).toBeInTheDocument();
  });

  it('shows no reason when a rejected row carries none', () => {
    render(<VerificationCardShell item={row({ status: 'REJECTED' })} />);
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.queryByText('Blurred scan')).not.toBeInTheDocument();
  });

  it('never leaks a stale reason once the row is under review again', () => {
    render(
      <VerificationCardShell item={row({ status: 'PENDING', reject_reason: 'Blurred scan' })} />,
    );
    expect(screen.getByText('Under review')).toBeInTheDocument();
    expect(screen.queryByText('Blurred scan')).not.toBeInTheDocument();
  });

  it('says a vendor matched the official record, with the name it holds', () => {
    render(
      <VerificationCardShell
        item={row({ type: 'PAN', status: 'APPROVED', vendor_check: { state: 'MATCHED', registered_name: 'ASHA RAO' } })}
      />,
    );
    expect(screen.getByTestId('verification-PAN-vendor-note')).toHaveTextContent('Verified with the official record.');
    expect(screen.getByTestId('verification-PAN-record-name')).toHaveTextContent('Name on record: ASHA RAO');
  });

  it('says a name mismatch went to the team', () => {
    render(
      <VerificationCardShell
        item={row({ type: 'AADHAAR', status: 'PENDING', vendor_check: { state: 'MISMATCH', registered_name: 'A RAO' } })}
      />,
    );
    expect(screen.getByTestId('verification-AADHAAR-vendor-note')).toHaveTextContent('The official record has a different name. Our team will review it.');
  });

  it('shows the review note without a record name when the vendor gave none', () => {
    render(<VerificationCardShell item={row({ type: 'PAN', status: 'PENDING', vendor_check: { state: 'ERROR', registered_name: null } })} />);
    expect(screen.getByTestId('verification-PAN-vendor-note')).toHaveTextContent('Our team will review this shortly.');
    expect(screen.queryByTestId('verification-PAN-record-name')).not.toBeInTheDocument();
  });

  it('shows no vendor line or name when the row has moved past the check', () => {
    render(<VerificationCardShell item={row({ type: 'PAN', status: 'REJECTED', vendor_check: { state: 'MISMATCH', registered_name: 'A RAO' } })} />);
    expect(screen.queryByTestId('verification-PAN-vendor-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('verification-PAN-record-name')).not.toBeInTheDocument();
  });

  it('is a green, closed accordion once verified, and opens on a tap', () => {
    render(<VerificationCardShell item={row({ type: 'PHONE', status: 'VERIFIED_BY_APP' })} />);
    expect(screen.getByTestId('verification-PHONE')).toHaveAttribute('data-state', 'verified');
    const header = screen.getByRole('button', { name: /Phone number/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
  });

  it('is a yellow, open accordion while not verified — rejected and under review included', () => {
    for (const status of ['NOT_SUBMITTED', 'PENDING', 'REJECTED'] as const) {
      const { unmount } = render(<VerificationCardShell item={row({ status })} />);
      expect(screen.getByTestId('verification-IDENTITY')).toHaveAttribute('data-state', 'unverified');
      expect(screen.getByRole('button', { name: /Identity/ })).toHaveAttribute('aria-expanded', 'true');
      unmount();
    }
  });

  it('renders the action slot beneath the chip', () => {
    render(
      <VerificationCardShell item={row()}>
        <button type="button">Upload document</button>
      </VerificationCardShell>,
    );
    expect(screen.getByRole('button', { name: 'Upload document' })).toBeInTheDocument();
  });
});

describe('VerificationCardShell, calm', () => {
  it('keeps the name, status and heading on a plain card without the state glyph', () => {
    render(
      <CardSurfaceContext.Provider value={{ borderRadius: '24px' }}>
        <VerificationCardShell item={row()} />
      </CardSurfaceContext.Provider>,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Identity Not Verified' })).toBeInTheDocument();
    expect(screen.queryByTestId('PendingOutlinedIcon')).not.toBeInTheDocument();
    expect(screen.getByTestId('verification-IDENTITY')).toHaveAttribute('data-state', 'unverified');
  });

  it('draws the state glyph on a console, where the card is tinted', () => {
    render(<VerificationCardShell item={row()} />);
    expect(screen.getByTestId('PendingOutlinedIcon')).toBeInTheDocument();
  });
});
