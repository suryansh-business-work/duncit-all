import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import RhfSwitch from '../../src/pages/cms/components/RhfSwitch';

function Harness({ hint }: Readonly<{ hint?: string }>) {
  const { control } = useForm({ defaultValues: { on: false } });
  return <RhfSwitch control={control} name="on" label="Show header" hint={hint} />;
}

describe('RhfSwitch', () => {
  it('shows its hint under the switch and still toggles', () => {
    render(<Harness hint="Off hides the header." />);
    expect(screen.getByText('Off hides the header.')).toBeInTheDocument();
    const input = screen.getByLabelText('Show header');
    fireEvent.click(input);
    expect(input).toBeChecked();
  });

  it('draws no hint line when none is given', () => {
    const { container } = render(<Harness />);
    expect(container.querySelector('.MuiFormHelperText-root')).toBeNull();
  });
});
