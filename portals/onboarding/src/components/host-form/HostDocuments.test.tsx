import { fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import type { MediaPickerFieldProps } from '@duncit/media-picker';
import HostIdentitySection from './HostIdentitySection';
import HostVerificationSection from './HostVerificationSection';
import { hostCreateInitialValues, type HostCreateValues } from '../../forms/host.form';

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

function Harness() {
  form = useForm<HostCreateValues>({ defaultValues: hostCreateInitialValues });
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
});
