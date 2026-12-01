import { useId } from 'react';

/** The picker's own sections are MUI's to test, and the uploads the media picker's: here both are a box that holds what they hold. */

interface MomentProps {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: boolean;
  helperText?: string;
  required?: boolean;
}

export function MomentBox({ label, value, onChange, error, helperText, required }: Readonly<MomentProps>) {
  const id = useId();
  return (
    <span>
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} required={required} aria-invalid={error} aria-describedby={`${id}-help`} onChange={(event) => onChange(event.target.value)} />
      <span id={`${id}-help`}>{helperText}</span>
    </span>
  );
}

interface MediaProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  folder?: string;
  accept?: string;
  required?: boolean;
  helperText?: string;
}

export function MediaBox({ label, value, onChange, folder, accept, required, helperText }: Readonly<MediaProps>) {
  const id = useId();
  return (
    <span>
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} required={required} data-folder={folder} data-accept={accept} onChange={(event) => onChange(event.target.value)} />
      <span>{helperText}</span>
    </span>
  );
}
