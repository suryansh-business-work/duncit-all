import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import IdentityNumberFields from '../../src/shared/IdentityNumberFields';

function Harness() {
  const { control, watch } = useForm({ defaultValues: { aadhar_number: '', pan_number: 'ABCDE1234F' } });
  return (
    <>
      <IdentityNumberFields control={control} />
      <output data-testid="values">{`${watch('aadhar_number')}|${watch('pan_number')}`}</output>
    </>
  );
}

describe('IdentityNumberFields', () => {
  it('shows both numbers from the form and writes an edit back to it', () => {
    render(<Harness />);
    const [aadhaar, pan] = screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(pan.value).toBe('ABCDE1234F');
    fireEvent.change(aadhaar, { target: { value: '499118665246' } });
    expect(screen.getByTestId('values')).toHaveTextContent('499118665246|ABCDE1234F');
  });
});
