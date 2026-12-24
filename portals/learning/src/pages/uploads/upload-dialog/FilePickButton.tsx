import { useRef, type ReactNode } from 'react';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  label: string;
  accept: string;
  onFile: (file: File) => void;
  startIcon?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  testId: string;
}

/** A button that opens the file chooser; the same file can be chosen twice in a row. */
export default function FilePickButton({ label, accept, onFile, startIcon, disabled, loading, testId }: Readonly<Props>) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        accept={accept}
        data-testid={`${testId}-input`}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
      <DuncitButton variant="outlined" size="small" startIcon={startIcon} disabled={disabled} loading={loading} onClick={() => input.current?.click()} data-testid={testId}>
        {label}
      </DuncitButton>
    </>
  );
}
