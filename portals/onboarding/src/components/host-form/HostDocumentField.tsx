import { useFormContext, useWatch } from 'react-hook-form';
import MediaPickerField from '../MediaPickerField';
import { useHostFieldProps } from './useHostFieldProps';
import type { HostCreateValues } from '../../forms/host.form';

interface Props {
  name: 'step2.aadhar_image_url' | 'step2.pan_image_url' | 'step3.police_verification_url';
  label: string;
}

/** A scan of an identity document: an image from the device, never stock or video. */
export default function HostDocumentField({ name, label }: Readonly<Props>) {
  const { control, setValue } = useFormContext<HostCreateValues>();
  const { hasError, errorMessage } = useHostFieldProps();
  const url = useWatch({ control, name });

  return (
    <MediaPickerField
      label={label}
      value={url ?? ''}
      onChange={(next) => setValue(name, next, { shouldValidate: true, shouldDirty: true })}
      helperText={hasError(name) ? errorMessage(name) : ' '}
      folder="/hosts/docs"
      accept="image/*"
      deviceOnly
    />
  );
}
