import { act, fireEvent, render, screen } from '@testing-library/react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import TimeOfDayField from '../src/TimeOfDayField';

// A deterministic stand-in for the MUI X picker (see picker-stub.tsx).
vi.mock('@mui/x-date-pickers/TimePicker', async () => ({ TimePicker: (await import('./picker-stub')).PickerStub }));

interface Hours {
  open: string;
}

let form: UseFormReturn<Hours> | undefined;

function Harness({ open }: Readonly<Hours>) {
  const methods = useForm<Hours>({ defaultValues: { open } });
  form = methods;
  return (
    <>
      <TimeOfDayField control={methods.control} name="open" label="Opens at" testId="opening-hours-open" />
      <output data-testid="value">{methods.watch('open')}</output>
    </>
  );
}

const field = () => screen.getByLabelText('Opens at');
const value = () => screen.getByTestId('value').textContent;

describe('TimeOfDayField', () => {
  it('shows the stored time on the picker and carries its test id', () => {
    render(<Harness open="09:30" />);
    const shown = new Date((field() as HTMLInputElement).value);
    expect([shown.getHours(), shown.getMinutes()]).toEqual([9, 30]);
    expect(screen.getByTestId('opening-hours-open')).toBe(field());
  });

  it('shows nothing on the picker for a blank time', () => {
    render(<Harness open="" />);
    expect((field() as HTMLInputElement).value).toBe('');
  });

  it('writes a picked time back as HH:mm', () => {
    render(<Harness open="09:00" />);
    fireEvent.change(field(), { target: { value: '2026-01-05T07:05' } });
    expect(value()).toBe('07:05');
  });

  it('writes a cleared or unreadable time back as blank', () => {
    render(<Harness open="09:00" />);
    fireEvent.change(field(), { target: { value: '' } });
    expect(value()).toBe('');
    fireEvent.change(field(), { target: { value: '2026-01-05T08:00' } });
    fireEvent.change(field(), { target: { value: 'not a time' } });
    expect(value()).toBe('');
  });

  it('shows the field error under the picker', () => {
    render(<Harness open="" />);
    expect(screen.queryByText('Pick a time')).toBeNull();
    act(() => form?.setError('open', { message: 'Pick a time' }));
    expect(screen.getByText('Pick a time')).toBeInTheDocument();
  });
});
