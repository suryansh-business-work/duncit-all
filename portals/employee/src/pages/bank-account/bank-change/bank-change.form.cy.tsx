import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { toBankChangeInput } from '@duncit/forms/schemas';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { BankChangeForm } from '.';

const PROOF = 'https://ik.imagekit.io/duncit/hr-bank-proof/cheque.pdf';
const REQUEST_ID = '00000000-0000-4000-8000-0000000000b1';
/** What a second mint would return — a retry must never carry it. */
const LATER_ID = '00000000-0000-4000-8000-0000000000b2';

// The uploader needs the media backend; a button that reports a stored file is
// the same contract as far as this form is concerned. It also shows the folder
// and file types it was given, which is what keeps the proof private.
vi.mock('@duncit/media-picker', () => ({
  SingleImageUploadField: ({
    value,
    onChange,
    buttonLabel,
    helperText,
    folder,
    accept,
  }: {
    value: string;
    onChange: (url: string) => void;
    buttonLabel: string;
    helperText: string;
    folder: string;
    accept: string;
  }) => (
    <div data-testid="proof-field" data-folder={folder} data-accept={accept} data-value={value}>
      <button type="button" onClick={() => onChange(PROOF)}>
        {buttonLabel}
      </button>
      <span>{helperText}</span>
    </div>
  ),
}));

const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

const fillValid = () => {
  type('bank-change-holder', '  Meera Nair ');
  type('bank-change-number', '123456789012');
  type('bank-change-confirm', '123456789012');
  type('bank-change-ifsc', 'hdfc0001234');
  fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
};

beforeEach(() => {
  vi.spyOn(crypto, 'randomUUID').mockReturnValueOnce(REQUEST_ID).mockReturnValue(LATER_ID);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('BankChangeForm', () => {
  it('uploads the proof privately, as an image or a PDF', () => {
    renderWithProviders(<BankChangeForm onCancel={vi.fn()} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('proof-field')).toHaveAttribute('data-folder', 'hr-bank-proof');
    expect(screen.getByTestId('proof-field')).toHaveAttribute('data-accept', 'image/*,.pdf');
    expect(screen.getByText(/Nothing changes until HR approves/)).toBeInTheDocument();
  });

  it('refuses account numbers that do not match', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<BankChangeForm onCancel={vi.fn()} onSubmit={onSubmit} />);
    fillValid();
    type('bank-change-confirm', '123456789013');
    fireEvent.click(screen.getByTestId('bank-change-submit'));
    expect(await screen.findByText('The account numbers do not match')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for the proof and a valid IFSC before sending', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<BankChangeForm onCancel={vi.fn()} onSubmit={onSubmit} />);
    type('bank-change-holder', 'Meera Nair');
    type('bank-change-number', '12345');
    type('bank-change-ifsc', 'HDFC01234');
    fireEvent.click(screen.getByTestId('bank-change-submit'));
    expect(await screen.findByText('Upload a cancelled cheque or the first page of your passbook')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid IFSC, for example HDFC0001234')).toBeInTheDocument();
    expect(screen.getByText('An account number is 6 to 18 digits')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends exactly what toBankChangeInput makes of the form, trimmed and upper-cased', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<BankChangeForm onCancel={vi.fn()} onSubmit={onSubmit} />);
    fillValid();
    fireEvent.click(screen.getByTestId('bank-change-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const expected = toBankChangeInput(
      {
        account_holder_name: 'Meera Nair',
        account_number: '123456789012',
        account_number_confirm: '123456789012',
        ifsc: 'HDFC0001234',
        bank_name: '',
        proof_url: PROOF,
        note: '',
      },
      REQUEST_ID,
    );
    expect(onSubmit.mock.calls[0][0]).toEqual(expected);
    expect(expected).toMatchObject({ account_holder_name: 'Meera Nair', ifsc: 'HDFC0001234', bank_name: null, note: null });
  });

  it('keeps one request id across a retry, so HR never gets the change twice', async () => {
    const onSubmit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<BankChangeForm onCancel={vi.fn()} onSubmit={onSubmit} />);
    fillValid();
    fireEvent.click(screen.getByTestId('bank-change-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByTestId('bank-change-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[0][0].client_request_id).toBe(REQUEST_ID);
    expect(onSubmit.mock.calls[1][0].client_request_id).toBe(REQUEST_ID);
  });

  it('closes without sending on Cancel', () => {
    const onCancel = vi.fn();
    const onSubmit = vi.fn();
    renderWithProviders(<BankChangeForm onCancel={onCancel} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('bank-change-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
