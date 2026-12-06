/**
 * Aadhaar and PAN: a number and a card photo travel together. The card is
 * uploaded only once the number passes, so a typo never leaves an orphan
 * upload, and a locked row shows what is on file instead of a form.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const upload = vi.fn();

vi.mock('@duncit/media-picker', () => ({
  useImagekitBase64Upload: () => ({ upload, uploading: false }),
}));

vi.mock('@duncit/ai-monitoring/mui', () => ({
  AiMonitoringChip: () => <span>AI Monitoring</span>,
}));

const { default: DocumentNumberCard } = await import('../src/mui/DocumentNumberCard');
const { SUBMIT_AADHAAR_VERIFICATION, SUBMIT_PAN_VERIFICATION } = await import('../src/mui/queries');
const { MAX_DOC_BYTES } = await import('../src');
type Verification = import('../src').Verification;

const URL = 'https://ik.duncit.com/verifications/card.png';

const row = (type: 'AADHAAR' | 'PAN', over: Partial<Verification> = {}): Verification => ({
  type,
  status: 'NOT_SUBMITTED',
  document_url: null,
  reject_reason: null,
  address: null,
  ...over,
});

const aadhaarMock: MockedResponse = {
  request: { query: SUBMIT_AADHAAR_VERIFICATION, variables: { aadhaar_number: '499118665246', document_url: URL } },
  result: { data: { submitAadhaarVerification: { type: 'AADHAAR', status: 'PENDING' } } },
};

const panMock: MockedResponse = {
  request: { query: SUBMIT_PAN_VERIFICATION, variables: { pan_number: 'ABCDE1234F', document_url: URL } },
  result: { data: { submitPanVerification: { type: 'PAN', status: 'PENDING' } } },
};

function setup(item: Verification, mocks: MockedResponse[], extra: { autoCheck?: boolean; footer?: import('react').ReactNode } = {}) {
  const onChanged = vi.fn();
  const onError = vi.fn();
  const kind = item.type as 'AADHAAR' | 'PAN';
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <DocumentNumberCard item={item} kind={kind} onChanged={onChanged} onError={onError} {...extra} />
    </MockedProvider>,
  );
  return { onChanged, onError };
}

function fileOf(size: number): File {
  const file = new File(['x'], 'card.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(`${id}-number`), { target: { value } });
const pick = (id: string, files: File[]) => fireEvent.change(screen.getByTestId(`${id}-file`), { target: { files } });
const submit = (id: string) => fireEvent.click(screen.getByTestId(`${id}-submit`));

beforeEach(() => {
  vi.clearAllMocks();
  upload.mockResolvedValue({ url: URL });
});

describe('DocumentNumberCard — Aadhaar', () => {
  const id = 'verification-aadhaar';

  it('uploads the card and submits the digits of the number', async () => {
    const { onChanged, onError } = setup(row('AADHAAR'), [aadhaarMock]);
    type(id, '4991 1866 5246');
    pick(id, [fileOf(1024)]);
    expect(screen.getByTestId(`${id}-file-name`)).toHaveTextContent('card.png');
    expect(screen.getByTestId(`${id}-choose`)).toHaveTextContent('Card chosen');
    submit(id);

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(upload).toHaveBeenCalledWith(expect.any(File), { folder: '/verifications', allowDocuments: true });
    expect(onError).not.toHaveBeenCalled();
  });

  it('names a wrong number on the field and sends nothing', async () => {
    const { onChanged } = setup(row('AADHAAR'), [aadhaarMock]);
    type(id, '2341 2341 2345');
    pick(id, [fileOf(1024)]);
    submit(id);

    expect(await screen.findByText('Enter the 12-digit Aadhaar number exactly as printed on the card')).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('asks for the card before uploading anything', async () => {
    const { onError } = setup(row('AADHAAR'), [aadhaarMock]);
    type(id, '4991 1866 5246');
    submit(id);

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Choose a photo or PDF of the card first.'));
    expect(upload).not.toHaveBeenCalled();
  });

  it('refuses a card over the size cap and keeps none chosen', () => {
    const { onError } = setup(row('AADHAAR'), [aadhaarMock]);
    pick(id, [fileOf(MAX_DOC_BYTES + 1)]);
    expect(onError).toHaveBeenCalledWith('Please upload a document under 4 MB.');
    expect(screen.queryByTestId(`${id}-file-name`)).not.toBeInTheDocument();
  });

  it('ignores a cancelled picker', () => {
    const { onError } = setup(row('AADHAAR'), [aadhaarMock]);
    pick(id, []);
    expect(onError).not.toHaveBeenCalled();
    expect(screen.getByTestId(`${id}-choose`)).toHaveTextContent('Choose card');
  });

  it('opens the picker from the button', () => {
    setup(row('AADHAAR'), [aadhaarMock]);
    const input = screen.getByTestId(`${id}-file`) as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByTestId(`${id}-choose`));
    expect(click).toHaveBeenCalled();
  });

  it('passes the server refusal to the host', async () => {
    const refused: MockedResponse = { ...aadhaarMock, error: new Error('Aadhaar is under review') };
    const { onChanged, onError } = setup(row('AADHAAR'), [refused]);
    type(id, '4991 1866 5246');
    pick(id, [fileOf(1024)]);
    submit(id);

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Aadhaar is under review'));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('falls back to the localized message when the failure has none', async () => {
    upload.mockRejectedValue('boom');
    const { onError } = setup(row('AADHAAR'), [aadhaarMock]);
    type(id, '4991 1866 5246');
    pick(id, [fileOf(1024)]);
    submit(id);

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Could not submit. Please try again.'));
  });

  it('shows the last four on file and no form once approved', () => {
    setup(row('AADHAAR', { status: 'APPROVED', aadhaar_last4: '5246' }), []);
    expect(screen.getByTestId(`${id}-on-file`)).toHaveTextContent('Aadhaar on file: XXXX XXXX 5246');
    expect(screen.queryByTestId(`${id}-number`)).not.toBeInTheDocument();
  });

  it('keeps the form under a rejected number so it can be sent again', () => {
    setup(row('AADHAAR', { status: 'REJECTED', aadhaar_last4: '5246', reject_reason: 'Card is blurred' }), []);
    expect(screen.getByTestId(`${id}-on-file`)).toBeInTheDocument();
    expect(screen.getByTestId(`${id}-number`)).toBeInTheDocument();
    expect(screen.getByText('Card is blurred')).toBeInTheDocument();
  });
});

describe('DocumentNumberCard — PAN', () => {
  const id = 'verification-pan';

  it('submits the PAN upper-cased', async () => {
    const { onChanged } = setup(row('PAN'), [panMock]);
    type(id, 'abcde1234f');
    pick(id, [fileOf(1024)]);
    submit(id);

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  });

  it('shows the masked PAN while under review, with no form', () => {
    setup(row('PAN', { status: 'PENDING', pan_number: '••••••234F' }), []);
    expect(screen.getByTestId(`${id}-on-file`)).toHaveTextContent('PAN on file: ••••••234F');
    expect(screen.queryByTestId(`${id}-submit`)).not.toBeInTheDocument();
  });

  it('verifies a PAN at once without a card when a vendor checks it', async () => {
    const noCard: MockedResponse = {
      request: { query: SUBMIT_PAN_VERIFICATION, variables: { pan_number: 'ABCDE1234F', document_url: null } },
      result: { data: { submitPanVerification: { type: 'PAN', status: 'APPROVED' } } },
    };
    const { onChanged, onError } = setup(row('PAN'), [noCard], { autoCheck: true });
    expect(screen.getByText('We check your PAN with the Income Tax records. Adding a photo of the card is optional.')).toBeInTheDocument();
    expect(screen.getByTestId(`${id}-submit`)).toHaveTextContent('Verify PAN');
    type(id, 'ABCDE1234F');
    submit(id);

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(upload).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('still uploads a card chosen alongside a vendor check', async () => {
    const { onChanged } = setup(row('PAN'), [panMock], { autoCheck: true });
    type(id, 'ABCDE1234F');
    pick(id, [fileOf(1024)]);
    submit(id);

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('renders the footer under the submit button', () => {
    setup(row('PAN'), [], { footer: <button type="button">Switch</button> });
    expect(screen.getByRole('button', { name: 'Switch' })).toBeInTheDocument();
  });

  it('shows no on-file line before anything was sent', () => {
    setup(row('PAN'), []);
    expect(screen.queryByTestId(`${id}-on-file`)).not.toBeInTheDocument();
  });
});
