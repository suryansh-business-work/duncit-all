import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { DocumentNumberCard } from '@/screens/VerificationScreen/DocumentNumberCard';
import type { Verification } from '@/hooks/useVerifications';
import { renderWithProviders } from '@/utils/test-utils';

const doc = { base64: 'abc', mimeType: 'image/jpeg', fileName: 'aadhaar.jpg', size: 1024 };

const row = (type: 'AADHAAR' | 'PAN', over: Record<string, unknown> = {}) =>
  ({
    type,
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
    ...over,
  }) as unknown as Verification;

function setup(
  item: Verification,
  over: Partial<Record<'onPickImage' | 'onPickPdf' | 'onSubmit', jest.Mock>> = {},
  busy = false,
) {
  const props = {
    onPickImage: jest.fn().mockResolvedValue(doc),
    onPickPdf: jest
      .fn()
      .mockResolvedValue({ ...doc, fileName: 'aadhaar.pdf', mimeType: 'application/pdf' }),
    onSubmit: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  const kind = (item as { type: 'AADHAAR' | 'PAN' }).type;
  renderWithProviders(<DocumentNumberCard item={item} kind={kind} busy={busy} {...props} />);
  return props;
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

describe('DocumentNumberCard', () => {
  it('sends the typed Aadhaar number with the chosen photo', async () => {
    const { onSubmit } = setup(row('AADHAAR'));
    fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
    await press('verification-aadhaar-photo');
    expect(screen.getByTestId('verification-aadhaar-file-name')).toHaveTextContent(
      'Card chosen: aadhaar.jpg',
    );
    await press('verification-aadhaar-submit');

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('4991 1866 5246', doc));
  });

  it('takes a PDF of the card too', async () => {
    const { onPickPdf } = setup(row('PAN'));
    await press('verification-pan-pdf');
    expect(onPickPdf).toHaveBeenCalled();
    expect(screen.getByTestId('verification-pan-file-name')).toHaveTextContent(/aadhaar.pdf/);
  });

  it('names a wrong number and sends nothing', async () => {
    const { onSubmit } = setup(row('AADHAAR'));
    fireEvent.changeText(screen.getByTestId('field-value'), '2341 2341 2345');
    await press('verification-aadhaar-photo');
    await press('verification-aadhaar-submit');

    await waitFor(() =>
      expect(
        screen.getByText('Enter the 12-digit Aadhaar number exactly as printed on the card'),
      ).toBeOnTheScreen(),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for the card before sending', async () => {
    const { onSubmit } = setup(row('PAN'));
    fireEvent.changeText(screen.getByTestId('field-value'), 'ABCDE1234F');
    await press('verification-pan-submit');

    await waitFor(() =>
      expect(screen.getByTestId('verification-pan-error')).toHaveTextContent(
        'Choose a photo or PDF of the card first.',
      ),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a card over 4 MB and keeps none chosen', async () => {
    setup(row('AADHAAR'), {
      onPickImage: jest.fn().mockResolvedValue({ ...doc, size: 5 * 1024 * 1024 }),
    });
    await press('verification-aadhaar-photo');
    expect(screen.getByTestId('verification-aadhaar-error')).toHaveTextContent(
      'Please upload a document under 4 MB.',
    );
    expect(screen.getByTestId('verification-aadhaar-file-name')).toHaveTextContent('Choose card');
  });

  it('ignores a cancelled picker', async () => {
    setup(row('AADHAAR'), { onPickImage: jest.fn().mockResolvedValue(null) });
    await press('verification-aadhaar-photo');
    expect(screen.queryByTestId('verification-aadhaar-error')).toBeNull();
    expect(screen.getByTestId('verification-aadhaar-file-name')).toHaveTextContent('Choose card');
  });

  it('says why when the picker fails, such as a refused permission', async () => {
    setup(row('AADHAAR'), {
      onPickImage: jest.fn().mockRejectedValue(new Error('Allow photo access to upload.')),
    });
    await press('verification-aadhaar-photo');
    expect(screen.getByTestId('verification-aadhaar-error')).toHaveTextContent(
      'Allow photo access to upload.',
    );
  });

  it('shows the server refusal under the form', async () => {
    setup(row('PAN'), { onSubmit: jest.fn().mockRejectedValue(new Error('PAN is under review')) });
    fireEvent.changeText(screen.getByTestId('field-value'), 'ABCDE1234F');
    await press('verification-pan-photo');
    await press('verification-pan-submit');

    await waitFor(() =>
      expect(screen.getByTestId('verification-pan-error')).toHaveTextContent('PAN is under review'),
    );
  });

  it('falls back to the localized message when the failure has none', async () => {
    setup(row('PAN'), { onSubmit: jest.fn().mockRejectedValue('boom') });
    fireEvent.changeText(screen.getByTestId('field-value'), 'ABCDE1234F');
    await press('verification-pan-photo');
    await press('verification-pan-submit');

    await waitFor(() =>
      expect(screen.getByTestId('verification-pan-error')).toHaveTextContent(
        'Could not submit. Please try again.',
      ),
    );
  });

  it('turns the pickers off and says it is sending while busy', () => {
    setup(row('AADHAAR'), {}, true);
    expect(screen.getByTestId('verification-aadhaar-photo').props['aria-disabled']).toBe(true);
    expect(screen.getByTestId('verification-aadhaar-pdf').props['aria-disabled']).toBe(true);
    expect(screen.getByTestId('verification-aadhaar-submit')).toHaveTextContent('Submitting…');
  });

  it('shows only the last four once approved, with no form', async () => {
    setup(row('AADHAAR', { status: 'APPROVED', aadhaar_last4: '5246' }));
    // A verified type starts closed: the person opens it to read it.
    await press('verification-AADHAAR-toggle');
    expect(screen.getByTestId('verification-aadhaar-on-file')).toHaveTextContent(
      'Aadhaar on file: XXXX XXXX 5246',
    );
    expect(screen.queryByTestId('field-value')).toBeNull();
  });

  it('keeps the masked PAN above the form after a rejection', () => {
    setup(
      row('PAN', {
        status: 'REJECTED',
        pan_number: '••••••234F',
        reject_reason: 'Card is blurred',
      }),
    );
    expect(screen.getByTestId('verification-pan-on-file')).toHaveTextContent(
      'PAN on file: ••••••234F',
    );
    expect(screen.getByText('Card is blurred')).toBeOnTheScreen();
    expect(screen.getByTestId('field-value')).toBeOnTheScreen();
  });

  it('says the vendor matched the official record, with the name it holds', async () => {
    setup(
      row('PAN', {
        status: 'APPROVED',
        pan_number: '••••••234F',
        vendor_check: { state: 'MATCHED', registered_name: 'ASHA RAO' },
      }),
    );
    await press('verification-PAN-toggle');
    expect(screen.getByTestId('verification-PAN-vendor-note')).toHaveTextContent(
      'Verified with the official record.',
    );
    expect(screen.getByTestId('verification-PAN-record-name')).toHaveTextContent(
      'Name on record: ASHA RAO',
    );
  });

  it('says a pending check goes to the team, without a name the vendor did not give', () => {
    setup(
      row('PAN', { status: 'PENDING', vendor_check: { state: 'ERROR', registered_name: null } }),
    );
    expect(screen.getByTestId('verification-PAN-vendor-note')).toHaveTextContent(
      'Our team will review this shortly.',
    );
    expect(screen.queryByTestId('verification-PAN-record-name')).toBeNull();
  });

  it('shows the footer under the submit pill', () => {
    const { Text } = jest.requireActual('react-native');
    renderWithProviders(
      <DocumentNumberCard
        item={row('AADHAAR')}
        kind="AADHAAR"
        busy={false}
        footer={<Text>Verify with OTP instead</Text>}
        onPickImage={jest.fn()}
        onPickPdf={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );
    expect(screen.getByText('Verify with OTP instead')).toBeOnTheScreen();
  });
});
