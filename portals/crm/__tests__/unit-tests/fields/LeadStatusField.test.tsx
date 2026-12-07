import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import LeadStatusField from '@/forms/fields/LeadStatusField';

const STAGES = ['New', 'Contacted', 'Follow-up', 'Negotiation', 'Won', 'Lost'];

function ValueProbe() {
  const value = useWatch({ name: 'lead_status' }) as string | undefined;
  return <output data-testid="value">{value ?? ''}</output>;
}

/** A lead form; `loaded` is the lead the editor resets the form to once it arrives. */
function Harness({ initial, loaded }: Readonly<{ initial?: string; loaded?: string }>) {
  const methods = useForm<{ lead_status?: string }>({ defaultValues: initial === undefined ? {} : { lead_status: initial } });
  useEffect(() => {
    if (loaded) methods.reset({ lead_status: loaded });
  }, [loaded, methods]);
  return (
    <FormProvider {...methods}>
      <LeadStatusField options={STAGES} />
      <ValueProbe />
    </FormProvider>
  );
}

const options = () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Lead Status/ }));
  return within(screen.getByRole('listbox')).getAllByRole('option');
};
const blocked = () =>
  options()
    .filter((o) => o.getAttribute('aria-disabled') === 'true')
    .map((o) => o.textContent);

describe('LeadStatusField', () => {
  it('greys out every stage before the one the lead is saved in, so it only moves forward', () => {
    render(<Harness initial="Follow-up" />);
    expect(blocked()).toEqual(['New', 'Contacted']);
  });

  it('lets a later stage be picked', () => {
    render(<Harness initial="Contacted" />);
    fireEvent.click(options().find((o) => o.textContent === 'Won') as HTMLElement);
    expect(screen.getByTestId('value')).toHaveTextContent('Won');
  });

  it('measures from the lead the form was reset to, not from what was picked since', () => {
    render(<Harness initial="New" loaded="Negotiation" />);
    expect(blocked()).toEqual(['New', 'Contacted', 'Follow-up']);
  });

  it('blocks nothing on a new lead', () => {
    render(<Harness />);
    const all = options();
    expect(all.map((o) => o.textContent)).toEqual(STAGES);
    expect(all.filter((o) => o.getAttribute('aria-disabled') === 'true')).toEqual([]);
  });
});
