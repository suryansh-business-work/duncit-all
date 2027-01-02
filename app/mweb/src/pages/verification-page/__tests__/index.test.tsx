import '@testing-library/jest-dom/vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { ALL_VERIFICATION_TYPES } from '@duncit/verification';
import { MY_VERIFICATIONS, VERIFICATION_OPTIONS } from '@duncit/verification/mui';

/**
 * The cards are @duncit/verification's own (tested there). Stubbed here to show
 * what the page hands them: the rows, and which checks the KYC vendor answers.
 */
vi.mock('@duncit/verification/mui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  VerificationCards: ({
    items,
    options,
    onChanged,
    onError,
  }: {
    items: { type: string; status: string }[];
    options?: { aadhaar_otp: boolean; pan_auto_check: boolean } | null;
    onChanged: () => void;
    onError: (message: string) => void;
  }) => (
    <section data-testid="cards">
      <output data-testid="items">{items.map((item) => `${item.type}:${item.status}`).join(',')}</output>
      <output data-testid="options">{options ? `otp:${options.aadhaar_otp},pan:${options.pan_auto_check}` : 'manual'}</output>
      <PinnedAction testId="stub-action-bar">
        <button type="submit">send check</button>
      </PinnedAction>
      <button type="button" onClick={onChanged}>
        card changed
      </button>
      <button type="button" onClick={() => onError('Document is too large')}>
        card failed
      </button>
    </section>
  ),
}));

const { default: VerificationPage } = await import('../index');

const rowsMock = (rows: { type: string; status: string }[]): MockedResponse => ({
  request: { query: MY_VERIFICATIONS, variables: { types: ALL_VERIFICATION_TYPES } },
  result: {
    data: {
      myVerifications: rows.map((row) => ({
        __typename: 'Verification',
        ...row,
        document_url: null,
        reject_reason: null,
        address: null,
        aadhaar_last4: null,
        pan_number: null,
        bank: null,
        bank_check: null,
        bank_attempts_left: null,
        vendor_check: null,
      })),
    },
  },
  maxUsageCount: 5,
});

const optionsMock = (aadhaar_otp: boolean, pan_auto_check: boolean): MockedResponse => ({
  request: { query: VERIFICATION_OPTIONS },
  result: { data: { myVerificationOptions: { __typename: 'VerificationOptions', aadhaar_otp, pan_auto_check } } },
});

const mount = (mocks: MockedResponse[], url = '/verification?check=PAN') =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[url]}>
        <VerificationPage />
      </MemoryRouter>
    </MockedProvider>,
  );

describe('mWeb VerificationPage', () => {
  it('shows a spinner, then hands the cards every row', async () => {
    mount([rowsMock([{ type: 'PAN', status: 'NOT_SUBMITTED' }]), optionsMock(false, false)]);
    expect(screen.getByTestId('verification-page-loading')).toBeInTheDocument();
    expect((await screen.findByTestId('items')).textContent).toBe('PAN:NOT_SUBMITTED');
  });

  it('hands the cards what the active KYC vendor can check', async () => {
    mount([rowsMock([{ type: 'PAN', status: 'NOT_SUBMITTED' }]), optionsMock(true, true)]);
    await waitFor(() => expect(screen.getByTestId('options').textContent).toBe('otp:true,pan:true'));
  });

  it('keeps the cards on manual review when the options cannot be read', async () => {
    mount([rowsMock([{ type: 'PAN', status: 'NOT_SUBMITTED' }]), { request: { query: VERIFICATION_OPTIONS }, error: new Error('down') }]);
    expect((await screen.findByTestId('options')).textContent).toBe('manual');
  });

  it('lists every check as a row that opens its own page', async () => {
    mount(
      [
        rowsMock([
          { type: 'PAN', status: 'NOT_SUBMITTED' },
          { type: 'ADDRESS', status: 'PENDING' },
          { type: 'IDENTITY', status: 'REJECTED' },
          { type: 'EMAIL', status: 'VERIFIED_BY_APP' },
        ]),
        optionsMock(false, false),
      ],
      '/verification',
    );
    fireEvent.click(await screen.findByTestId('verification-row-ADDRESS'));
    expect(screen.getByTestId('items').textContent).toBe('ADDRESS:PENDING');
    expect(screen.queryByTestId('verification-rows')).not.toBeInTheDocument();
  });

  it('brings a card failure into view, as its button may be pinned far from it', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    mount([rowsMock([{ type: 'PAN', status: 'NOT_SUBMITTED' }]), optionsMock(false, false)]);
    fireEvent.click(await screen.findByRole('button', { name: 'card failed' }));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it.each(['ADDRESS', 'BANK_ACCOUNT', 'PAN'])('lets the %s card pin its main action on the page bar', async (type) => {
    mount([rowsMock([{ type, status: 'NOT_SUBMITTED' }]), optionsMock(false, false)], `/verification?check=${type}`);
    // Only a host with a bar wraps the button in one; a console draws it in place.
    const bar = await screen.findByTestId('stub-action-bar');
    expect(bar).toContainElement(screen.getByRole('button', { name: 'send check' }));
  });

  it('shows the server message when the rows cannot be read', async () => {
    mount([{ request: { query: MY_VERIFICATIONS, variables: { types: ALL_VERIFICATION_TYPES } }, error: new Error('Verification is down') }]);
    expect(await screen.findByTestId('verification-page-error')).toHaveTextContent('Verification is down');
  });

  it('confirms a submission and shows a card failure, each dismissable', async () => {
    mount([rowsMock([{ type: 'PAN', status: 'NOT_SUBMITTED' }]), optionsMock(false, false)]);
    fireEvent.click(await screen.findByRole('button', { name: 'card changed' }));
    expect(await screen.findByTestId('verification-page-snack')).toHaveTextContent('Submitted for review.');

    fireEvent.click(screen.getByRole('button', { name: 'card failed' }));
    expect(screen.getByTestId('verification-page-snack')).toHaveTextContent('Document is too large');
    fireEvent.click(screen.getByTestId('verification-page-snack').querySelector('button') as HTMLElement);
    await waitFor(() => expect(screen.queryByTestId('verification-page-snack')).not.toBeInTheDocument());
  });
});
