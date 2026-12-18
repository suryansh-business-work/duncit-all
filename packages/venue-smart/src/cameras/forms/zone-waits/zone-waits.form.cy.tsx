import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ZoneWaitsForm from './zone-waits.form';

const ZONE = { table_id: 't-1', label: 'T1', polygon: [], occupied_after_sec: 30, vacant_after_sec: 240 };
const occupied = () => screen.getByLabelText(/Mark taken after/);
const free = () => screen.getByLabelText(/Mark free after/);
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

describe('ZoneWaitsForm', () => {
  it('opens on the table’s own times and answers every edit at once', () => {
    const onChange = vi.fn();
    render(<ZoneWaitsForm zone={ZONE} onChange={onChange} />);
    expect(occupied()).toHaveValue('30');
    expect(free()).toHaveValue('240');
    expect(screen.getByText(/T1/)).toBeInTheDocument();
    type(occupied(), '600');
    expect(onChange).toHaveBeenLastCalledWith({ occupied_after_sec: 600, vacant_after_sec: 240 });
    type(free(), '10');
    expect(onChange).toHaveBeenLastCalledWith({ occupied_after_sec: 600, vacant_after_sec: 10 });
  });

  it('answers null and says the range for a time the server would refuse', async () => {
    const onChange = vi.fn();
    render(<ZoneWaitsForm zone={{ ...ZONE, occupied_after_sec: undefined, vacant_after_sec: undefined }} onChange={onChange} />);
    for (const wrong of ['4', '601', '', '1.5', 'abc']) {
      type(occupied(), wrong);
      expect(onChange).toHaveBeenLastCalledWith(null);
    }
    expect(await screen.findByText('Use 5 to 600 seconds')).toBeInTheDocument();
    type(occupied(), '5');
    type(free(), '1801');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(await screen.findByText('Use 10 to 1800 seconds')).toBeInTheDocument();
  });
});
