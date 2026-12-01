import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { FormHelperText, Stack } from '@mui/material';
import { SingleImageUploadField } from '@duncit/media-picker';

interface Props<V extends FieldValues> {
  control: Control<V>;
  name: Path<V>;
  label: string;
  hint: string;
  /** Where it is kept, as the console's own form keeps them. */
  folder: string;
}

/** A picture, uploaded and never typed in. */
export default function PictureField<V extends FieldValues>({ control, name, label, hint, folder }: Readonly<Props<V>>) {
  const { field, fieldState } = useController({ control, name });
  const pick = (url: string) => {
    field.onChange(url);
    // Left as soon as it is picked, so what was said of it is looked at again.
    field.onBlur();
  };
  return (
    <Stack spacing={0.5}>
      <SingleImageUploadField variant="avatar" shape="square" label={label} value={field.value} onChange={pick} folder={folder} helperText={hint} uploadTestId={`upload-${name}`} />
      {fieldState.error && (
        <FormHelperText error role="alert">
          {fieldState.error.message}
        </FormHelperText>
      )}
    </Stack>
  );
}
