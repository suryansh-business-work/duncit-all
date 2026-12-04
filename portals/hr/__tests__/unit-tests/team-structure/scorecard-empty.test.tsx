import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useForm, type DefaultValues } from 'react-hook-form';
import KraEditor from '../../../src/pages/team-structure/KraEditor';
import type { SeatControl, SeatFormOutput, SeatFormValues } from '../../../src/pages/team-structure/seat.schema';

vi.mock('@duncit/app-settings', async (io) => (await import('./support')).withKeys(await io<typeof import('@duncit/app-settings')>()));

/** A form that may be missing parts of the scorecard, as a seat saved before KRAs existed is. */
function Harness({ defaults, children }: Readonly<{ defaults: DefaultValues<SeatFormValues>; children: (control: SeatControl) => ReactNode }>) {
  const { control } = useForm<SeatFormValues, unknown, SeatFormOutput>({ defaultValues: defaults });
  return <>{children(control)}</>;
}

describe('the scorecard editor on a form without a scorecard', () => {
  it('shows no KRA total until a KRA is added, and then starts it at zero', () => {
    render(<Harness defaults={{ title: 'Rep' }}>{(control) => <KraEditor control={control} />}</Harness>);
    expect(screen.queryByText(/kra\.kraTotal/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'hr.teamStructure.kra.addKra' }));
    expect(screen.getByText('hr.teamStructure.kra.kraTotal|{"total":0}')).toBeInTheDocument();
  });

  it('shows no KPI total for a KRA without measures until one is added, and then starts it at zero', () => {
    render(<Harness defaults={{ kras: [{ title: 'Sales', description: '', weight: 100 }] }}>{(control) => <KraEditor control={control} />}</Harness>);
    expect(screen.getByText('hr.teamStructure.kra.kraTotal|{"total":100}')).toBeInTheDocument();
    expect(screen.queryByText(/kra\.kpiTotal/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'hr.teamStructure.kra.addKpi' }));
    expect(screen.getByText('hr.teamStructure.kra.kpiTotal|{"total":0}')).toBeInTheDocument();
  });
});
