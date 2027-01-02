import { act, fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import type { MediaPickerFieldProps } from '@duncit/media-picker';
import HostIdentitySection from './HostIdentitySection';
import HostVerificationSection from './HostVerificationSection';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';
import { hostCreateInitialValues, hostCreateSchema, type HostCreateValues } from '../../forms/host.form';

const UPLOADED = 'https://ik.imagekit.io/duncit/hosts/docs/card.jpg';

/** The picker has suites of its own: what matters here is what each box allows. */
vi.mock('@duncit/media-picker', () => ({
  MediaPickerField: ({ label, value, onChange, accept, deviceOnly, folder, labels }: Readonly<MediaPickerFieldProps>) => (
    <div data-testid={`picker-${label}`} data-accept={accept ?? ''} data-device-only={String(!!deviceOnly)} data-folder={folder}>
      <span>{value}</span>
      <button type="button" onClick={() => onChange(UPLOADED)}>
        upload {label}
      </button>
      <span>{labels.pick}</span>
    </div>
  ),
}));

let form: UseFormReturn<HostCreateValues>;

function Harness({ validate = false }: Readonly<{ validate?: boolean }>) {
  form = useForm<HostCreateValues>({
    defaultValues: hostCreateInitialValues,
    mode: 'onChange',
    resolver: validate ? (zodResolver(hostCreateSchema) as unknown as Resolver<HostCreateValues>) : undefined,
  });
  return (
    <FormProvider {...form}>
      <HostIdentitySection />
      <HostVerificationSection />
    </FormProvider>
  );
}

const toggle = (label: string) => screen.getByRole('switch', { name: label });

describe('host identity documents', () => {
  it('starts with every switch on and all three uploads offered', () => {
    render(<Harness />);

    for (const label of ['Collect Aadhaar', 'Collect PAN', 'Collect police verification']) {
      expect(toggle(label)).toBeChecked();
    }
    expect(toggle('Collect Aadhaar')).toHaveAccessibleDescription('Off: Aadhaar is not asked of this host.');
    expect(toggle('Collect PAN')).toHaveAccessibleDescription('Off: PAN is not asked of this host.');
    expect(toggle('Collect police verification')).toHaveAccessibleDescription(
      'Off: police verification is not asked of this host.',
    );
    expect(screen.getByLabelText(/Aadhar number/)).toBeInTheDocument();
    expect(screen.getByLabelText(/PAN number/i)).toBeInTheDocument();
  });

  it.each([
    ['Aadhaar card image', 'step2.aadhar_image_url'],
    ['PAN card image', 'step2.pan_image_url'],
    ['Police verification document', 'step3.police_verification_url'],
  ] as const)('takes "%s" as an image from the device only, and keeps the upload', (label, field) => {
    render(<Harness />);
    const box = screen.getByTestId(`picker-${label}`);

    expect(box).toHaveAttribute('data-accept', 'image/*');
    expect(box).toHaveAttribute('data-device-only', 'true');
    expect(box).toHaveAttribute('data-folder', '/hosts/docs');
    expect(box).toHaveTextContent('Pick from device');
    expect(box).not.toHaveTextContent('Pexels');

    fireEvent.click(screen.getByRole('button', { name: `upload ${label}` }));
    expect(form.getValues(field)).toBe(UPLOADED);
  });

  it('hides a document whose switch is turned off', () => {
    render(<Harness />);

    fireEvent.click(toggle('Collect Aadhaar'));
    expect(screen.queryByLabelText(/Aadhar number/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('picker-Aadhaar card image')).not.toBeInTheDocument();
    expect(screen.getByTestId('picker-PAN card image')).toBeInTheDocument();

    fireEvent.click(toggle('Collect PAN'));
    expect(screen.queryByTestId('picker-PAN card image')).not.toBeInTheDocument();

    fireEvent.click(toggle('Collect police verification'));
    expect(screen.queryByTestId('picker-Police verification document')).not.toBeInTheDocument();
    expect(form.getValues('step3.police_verification_required')).toBe(false);
  });

  it('treats a form started without the ID document list as none switched on', () => {
    function Legacy() {
      const legacy = useForm<HostCreateValues>({ defaultValues: { ...hostCreateInitialValues, step2: { ...hostCreateInitialValues.step2, id_documents: undefined } } });
      return (
        <FormProvider {...legacy}>
          <HostIdentitySection />
        </FormProvider>
      );
    }
    render(<Legacy />);
    expect(toggle('Collect Passport')).not.toBeChecked();
    expect(toggle('Collect Voter ID')).not.toBeChecked();
  });

  it('asks for another ID document in place of Aadhaar', () => {
    render(<Harness />);
    expect(screen.getByRole('note')).toHaveTextContent('Try to take another ID document instead of Aadhaar');
  });

  it.each([
    ['Collect Driving Licence', 'Driving Licence number', 'Driving Licence image', 'DRIVING_LICENCE'],
    ['Collect Voter ID', 'Voter ID number', 'Voter ID card image', 'VOTER_ID'],
    ['Collect Passport', 'Passport number', 'Passport image', 'PASSPORT'],
    ['Collect Electricity Bill', 'Electricity Bill consumer number', 'Electricity Bill image', 'ELECTRICITY_BILL'],
  ] as const)('"%s" starts off, and switched on opens its number and upload', (switchLabel, numberLabel, imageLabel, kind) => {
    render(<Harness />);
    expect(toggle(switchLabel)).not.toBeChecked();
    expect(screen.queryByLabelText(new RegExp(numberLabel))).not.toBeInTheDocument();

    fireEvent.click(toggle(switchLabel));
    fireEvent.change(screen.getByLabelText(new RegExp(numberLabel)), { target: { value: 'x1' } });
    fireEvent.click(screen.getByRole('button', { name: `upload ${imageLabel}` }));
    expect(screen.getByTestId(`picker-${imageLabel}`)).toHaveAttribute('data-folder', '/hosts/docs');
    expect(form.getValues('step2.id_documents')).toEqual([{ kind, number: 'x1', image_url: UPLOADED }]);

    fireEvent.click(toggle(switchLabel));
    expect(form.getValues('step2.id_documents')).toEqual([]);
    expect(screen.queryByLabelText(new RegExp(numberLabel))).not.toBeInTheDocument();
  });

  it('shows the hint for a fresh number, and the problem with a wrong or missing one', async () => {
    render(<Harness validate />);
    fireEvent.click(toggle('Collect Passport'));
    expect(screen.getByText('A letter and 7 digits, e.g. K1234567')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Passport number/), { target: { value: 'Q12' } });
    expect(await screen.findByText('This number does not match the document format')).toBeInTheDocument();

    // Emptied, it says so once the form is submitted, like every other field here.
    fireEvent.change(screen.getByLabelText(/Passport number/), { target: { value: '' } });
    await act(async () => {
      await form.handleSubmit(() => undefined)();
    });
    expect(await screen.findByText('Enter the document number')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Passport number/), { target: { value: 'k1234567' } });
    expect(await screen.findByText('A letter and 7 digits, e.g. K1234567')).toBeInTheDocument();
  });
});
