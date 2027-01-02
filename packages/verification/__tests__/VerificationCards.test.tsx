/**
 * The list is the piece each page used to own a copy of, and the copy is where
 * Email fell behind. These assert the routing, not the cards.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@duncit/media-picker', () => ({
  useImagekitBase64Upload: () => ({ upload: vi.fn(), uploading: false }),
}));

vi.mock('@duncit/ai-monitoring/mui', () => ({
  AiMonitoringChip: () => <span>AI Monitoring</span>,
}));

const { default: VerificationCards } = await import('../src/mui/VerificationCards');
const { default: EmailCard } = await import('../src/mui/EmailCard');
type Verification = import('../src').Verification;

const items: Verification[] = [
  {
    type: 'IDENTITY',
    status: 'NOT_SUBMITTED',
    document_url: null,
    reject_reason: null,
    address: null,
  },
  {
    type: 'ADDRESS',
    status: 'NOT_SUBMITTED',
    document_url: null,
    reject_reason: null,
    address: null,
  },
  {
    type: 'EMAIL',
    status: 'VERIFIED_BY_APP',
    document_url: null,
    reject_reason: null,
    address: null,
  },
  { type: 'PHONE', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null, contact_number: '+91 ••••••3210' },
  { type: 'WHATSAPP', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null, contact_number: null },
  { type: 'AADHAAR', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null },
  { type: 'PAN', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null },
  { type: 'BANK_ACCOUNT', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null },
];

describe('VerificationCards', () => {
  it('gives each type the card that can act on it', () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
        <VerificationCards items={items} onChanged={vi.fn()} onError={vi.fn()} />
      </MockedProvider>,
    );

    // Identity gets the file picker, Address gets the form, Email gets neither.
    expect(screen.getByTestId('verification-file-input')).toBeInTheDocument();
    expect(screen.getByLabelText('Address line 1')).toBeInTheDocument();
    expect(
      screen.getByText('Your email is verified when you sign in — no action needed here.'),
    ).toBeInTheDocument();
    // Aadhaar and PAN get a number with a card, the bank row gets the ₹1-check form.
    expect(screen.getByTestId('verification-aadhaar-number')).toBeInTheDocument();
    expect(screen.getByTestId('verification-pan-number')).toBeInTheDocument();
    expect(screen.getByTestId('verification-bank-submit')).toBeInTheDocument();
    // The phone gets a code to the number on file; WhatsApp, with no number yet, asks for one.
    expect(screen.getByTestId('verification-phone-send-code')).toBeInTheDocument();
    expect(screen.getByTestId('verification-whatsapp-missing')).toBeInTheDocument();
  });

  it('offers the Aadhaar OTP and a card-optional PAN when a vendor answers them', () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
        <VerificationCards items={items} onChanged={vi.fn()} onError={vi.fn()} options={{ aadhaar_otp: true, pan_auto_check: true }} />
      </MockedProvider>,
    );
    expect(screen.getByTestId('verification-aadhaar-send-otp')).toBeInTheDocument();
    expect(screen.queryByTestId('verification-aadhaar-number')).not.toBeInTheDocument();
    expect(screen.getByTestId('verification-pan-submit')).toHaveTextContent('Verify PAN');
  });

  it('keeps both on manual review when the vendor has no OTP flow and no PAN check', () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
        <VerificationCards items={items} onChanged={vi.fn()} onError={vi.fn()} options={{ aadhaar_otp: false, pan_auto_check: false }} />
      </MockedProvider>,
    );
    expect(screen.getByTestId('verification-aadhaar-number')).toBeInTheDocument();
    expect(screen.getByTestId('verification-pan-submit')).toHaveTextContent('Submit for review');
  });

  it('renders nothing for an empty roster', () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
        <VerificationCards items={[]} onChanged={vi.fn()} onError={vi.fn()} />
      </MockedProvider>,
    );
    expect(screen.queryByTestId('verification-IDENTITY')).not.toBeInTheDocument();
  });
});

describe('EmailCard', () => {
  it('is terminal — it states why there is nothing to do', () => {
    render(<EmailCard item={items[2]} />);
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Verified by the App')).toBeInTheDocument();
    expect(
      screen.getByText('Your email is verified when you sign in — no action needed here.'),
    ).toBeInTheDocument();
  });

  it('draws every row on the surface it is given, status beside the name', () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[]}>
        <VerificationCards
          items={items}
          surfaceSx={{ borderRadius: '24px' }}
          onChanged={vi.fn()}
          onError={vi.fn()}
        />
      </MockedProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 3, name: 'PAN Not Verified' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('PendingOutlinedIcon')).not.toBeInTheDocument();
  });
});
