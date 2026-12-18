/** The barcode field on its own: hands on a trimmed code, then empties and waits for the next scan. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BarcodeForm from './barcode.form';

const mount = () => {
  const onCode = vi.fn();
  render(<BarcodeForm onCode={onCode} />);
  return { onCode, box: screen.getByLabelText('Scan or type a barcode') as HTMLInputElement };
};

describe('BarcodeForm', () => {
  it('hands the code on without its spaces, empties and keeps the cursor for the next scan', async () => {
    const { onCode, box } = mount();
    fireEvent.change(box, { target: { value: ' 8901234567890 ' } });
    fireEvent.submit(screen.getByTestId('barcode-form'));
    await waitFor(() => expect(onCode).toHaveBeenCalledWith('8901234567890'));
    await waitFor(() => expect(box.value).toBe(''));
    expect(document.activeElement).toBe(box);
  });

  it('asks for a code when there is none', async () => {
    const { onCode, box } = mount();
    fireEvent.change(box, { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('barcode-submit'));
    expect(await screen.findByText('Scan or type a barcode first.')).toBeTruthy();
    expect(onCode).not.toHaveBeenCalled();
  });
});
