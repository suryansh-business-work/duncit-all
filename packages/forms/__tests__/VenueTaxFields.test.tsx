import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import VenueTaxFields from '../src/VenueTaxFields';
import { blankVenueTaxValues, type VenueTaxRates, type VenueTaxValues } from '../src/schemas';

/** A translator that shows the key, and the rate a note carries. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${options.vars.pct}` : key;

const rates = { standard_food_gst_pct: 5, specified_premises_gst_pct: 18, tariff_threshold: 7500 };

function Harness({ hasGstin, given }: Readonly<{ hasGstin: boolean; given?: VenueTaxRates | null }>) {
  const { control } = useForm<VenueTaxValues>({ defaultValues: blankVenueTaxValues });
  return <VenueTaxFields control={control} t={t} hasGstin={hasGstin} rates={given} />;
}

const category = () => screen.getByRole('combobox', { name: 'shell.venueTax.category' });

const pick = async (user: ReturnType<typeof userEvent.setup>, field: HTMLElement, option: string) => {
  await user.click(field);
  await user.click(screen.getByRole('option', { name: option }));
};

describe('VenueTaxFields', () => {
  it('offers no GST scheme to a venue with no GSTIN, and says no GST is added', () => {
    render(<Harness hasGstin={false} given={rates} />);
    expect(screen.queryByRole('combobox', { name: 'shell.venueTax.scheme' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('shell.venueTax.unregisteredNote');
  });

  it('warns a composition venue that its bills carry no GST', async () => {
    const user = userEvent.setup();
    render(<Harness hasGstin given={rates} />);
    await pick(user, screen.getByRole('combobox', { name: 'shell.venueTax.scheme' }), 'shell.venueTax.schemes.COMPOSITION');
    expect(screen.getByRole('status')).toHaveTextContent('shell.venueTax.compositionNote');
  });

  it('asks a hotel for its room rate and names the food GST it leads to', async () => {
    const user = userEvent.setup();
    render(<Harness hasGstin given={rates} />);
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    await pick(user, category(), 'shell.venueTax.categories.HOTEL');
    const tariff = screen.getByRole('spinbutton', { name: 'shell.venueTax.roomTariff' });
    expect(screen.getByRole('status')).toHaveTextContent('shell.venueTax.standardRateNote:5');
    await user.type(tariff, '9000');
    expect(screen.getByRole('status')).toHaveTextContent('shell.venueTax.specifiedPremisesNote:18');
    await user.clear(tariff);
    await user.click(screen.getByRole('switch', { name: 'shell.venueTax.optedIn' }));
    expect(screen.getByRole('status')).toHaveTextContent('shell.venueTax.specifiedPremisesNote:18');
  });

  it('states no rate before the config has answered', () => {
    render(<Harness hasGstin />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByTestId('venue-tax-fields')).toBeInTheDocument();
  });
});
