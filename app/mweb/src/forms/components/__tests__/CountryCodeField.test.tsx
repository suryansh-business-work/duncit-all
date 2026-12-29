import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import CountryCodeField from '../CountryCodeField';

function Field({
  inline,
  initial = '+91',
  refusal,
}: Readonly<{ inline?: boolean; initial?: string; refusal?: string }>) {
  const { control, setError } = useForm({ defaultValues: { dial: initial } });
  useEffect(() => {
    if (refusal) setError('dial', { message: refusal });
  }, [refusal, setError]);
  const dial = useWatch({ control, name: 'dial' });
  return (
    <>
      <CountryCodeField control={control} name="dial" label="Code" testId="dial" inline={inline} />
      <output data-testid="value">{dial}</output>
    </>
  );
}

const search = (value: string) => {
  const box = screen.getByTestId('dial-trigger');
  fireEvent.focus(box);
  fireEvent.mouseDown(box);
  fireEvent.change(box, { target: { value } });
};

describe('CountryCodeField', () => {
  it('is a labelled box that searches by country and stores the dial code', () => {
    render(<Field />);
    expect(screen.getByLabelText('Code')).toHaveValue('+91');
    search('united kingdom');
    fireEvent.click(screen.getByTestId('country-code-option-gb'));
    expect(screen.getByTestId('value')).toHaveTextContent('+44');
    fireEvent.click(screen.getByTitle('Clear'));
    expect(screen.getByTestId('value')).toHaveTextContent('');
  });

  it('is a bare named code, with nothing to clear or press, inside a joined row', () => {
    render(<Field inline />);
    expect(screen.getByRole('combobox', { name: 'Code' })).toHaveValue('+91');
    expect(screen.queryByTitle('Clear')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Open')).not.toBeInTheDocument();
    search('+44');
    fireEvent.click(screen.getByTestId('country-code-option-gb'));
    expect(screen.getByTestId('value')).toHaveTextContent('+44');
  });

  it('shows the form’s refusal under its own box', () => {
    render(<Field refusal="Pick a code" />);
    expect(screen.getByText('Pick a code')).toBeInTheDocument();
    expect(screen.getByLabelText('Code')).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps a code the list does not have, showing nothing for it', () => {
    render(<Field initial="+0000" />);
    expect(screen.getByLabelText('Code')).toHaveValue('');
    expect(screen.getByTestId('value')).toHaveTextContent('+0000');
  });
});
