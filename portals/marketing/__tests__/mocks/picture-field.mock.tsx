/**
 * `SingleImageUploadField` belongs to @duncit/media-picker and is tested there.
 * This stand-in is a file that is given, with what the field was asked for on
 * show, so a form's own use of it stays under test.
 *
 * Swap it in with:
 *   vi.mock('@duncit/media-picker', async (importOriginal) => ({
 *     ...(await importOriginal<typeof import('@duncit/media-picker')>()),
 *     SingleImageUploadField: (await import('../mocks/picture-field.mock')).PictureFieldStub,
 *   }));
 */
export const UPLOADED = 'https://ik.imagekit.io/duncit/new.jpg';

export interface PictureFieldStubProps {
  label: string;
  value: string;
  folder: string;
  helperText: string;
  onChange: (url: string) => void;
}

export function PictureFieldStub({ label, value, folder, helperText, onChange }: Readonly<PictureFieldStubProps>) {
  return (
    <fieldset aria-label={label} data-folder={folder} data-value={value}>
      <button type="button" onClick={() => onChange(UPLOADED)}>
        upload
      </button>
      <button type="button" onClick={() => onChange('')}>
        take away
      </button>
      <p>{helperText}</p>
    </fieldset>
  );
}
