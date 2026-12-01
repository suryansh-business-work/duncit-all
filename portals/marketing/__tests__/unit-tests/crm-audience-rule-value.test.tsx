import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { makeCrmField } from '../mocks';
import RuleValue from '../../src/pages/crm-audience-page/crm-audience-form/RuleValue';
import type { CrmAudienceField } from '../../src/pages/crm-audience-page/types';

/** What a comparison is made against: a control for each shape of value, and none when it needs none. */

const onValue = vi.fn();
const onValues = vi.fn();

/** Holds the value the way the form does, so typing twice builds on the first. */
function Harness({ field, op, start = [], error }: Readonly<{ field: CrmAudienceField; op: string; start?: string[]; error?: string }>) {
  const [value, setValue] = useState('');
  const [values, setValues] = useState(start);
  return (
    <RuleValue
      field={field}
      op={op}
      value={value}
      values={values}
      error={error}
      onValue={(next) => {
        onValue(next);
        setValue(next);
      }}
      onValues={(next) => {
        onValues(next);
        setValues(next);
      }}
    />
  );
}

const show = (over: Partial<CrmAudienceField>, op: string, rest: { start?: string[]; error?: string } = {}) => {
  onValue.mockClear();
  onValues.mockClear();
  return renderWithProviders(<Harness field={makeCrmField(over)} op={op} {...rest} />);
};
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('a list of values', () => {
  it('offers the server’s options by name, and collects as many as are picked', () => {
    show({ key: 'assigned_to', options: [{ value: '__none__', label: '__none__' }, { value: 'u1', label: 'Ravi Kumar' }] }, 'in');
    fireEvent.mouseDown(screen.getByLabelText('Values'));
    const options = within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Nothing set', 'Ravi Kumar']);
    fireEvent.click(screen.getByRole('option', { name: 'Ravi Kumar' }));
    expect(onValues).toHaveBeenLastCalledWith(['u1']);
    fireEvent.mouseDown(screen.getByLabelText('Values'));
    fireEvent.click(screen.getByRole('option', { name: 'Nothing set' }));
    expect(onValues).toHaveBeenLastCalledWith(['u1', '__none__']);
  });

  it('keeps showing a picked value that is no longer offered', () => {
    show({}, 'not_in', { start: ['Agra'] });
    expect(screen.getByText('Agra')).toBeInTheDocument();
  });

  it('says what is missing', () => {
    show({}, 'in', { error: 'Pick at least one value' });
    expect(screen.getByText('Pick at least one value')).toBeInTheDocument();
    expect(screen.getByLabelText('Values')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('two ends', () => {
  it('of numbers, each kept in its own place whichever is typed first', () => {
    show({ key: 'quality_score', kind: 'NUMBER' }, 'between');
    type('To', '90');
    expect(onValues).toHaveBeenLastCalledWith(['', '90']);
    type('From', '10');
    expect(onValues).toHaveBeenLastCalledWith(['10', '90']);
  });

  it('of days, sent as days whatever the picker shows', () => {
    show({ key: 'created_at', kind: 'DATE' }, 'between', { start: ['2026-11-01', 'not a day'], error: 'Pick both dates, earliest first' });
    expect(screen.getByText('Pick both dates, earliest first')).toBeInTheDocument();
    const [from, to] = screen.getAllByRole('group');
    expect(within(from).getByRole('spinbutton', { name: 'Day' })).toHaveTextContent('01');
    // A stored value that is no day shows an empty picker, not a broken one.
    expect(within(to).getByRole('spinbutton', { name: 'Day' })).toHaveTextContent('DD');
    fireEvent.change(from.parentElement?.querySelector('input') as HTMLInputElement, { target: { value: '11/05/2026' } });
    expect(onValues).toHaveBeenLastCalledWith(['2026-11-05', 'not a day']);
    fireEvent.change(from.parentElement?.querySelector('input') as HTMLInputElement, { target: { value: '' } });
    expect(onValues).toHaveBeenLastCalledWith(['', 'not a day']);
  });

  it('of a follow-up’s days too', () => {
    show({ key: 'follow_up', kind: 'FOLLOW_UP' }, 'between');
    expect(screen.getAllByRole('spinbutton', { name: 'Day' })).toHaveLength(2);
    expect(screen.queryByLabelText('Number')).not.toBeInTheDocument();
  });
});

describe('near a place', () => {
  it('is a city, an area that may be left out, and a distance, always in that order', () => {
    show({ key: 'near', kind: 'NEAR', options: [{ value: 'Pune', label: 'Pune' }] }, 'near');
    type('Distance in km', '5');
    expect(onValues).toHaveBeenLastCalledWith(['', '', '5']);
    fireEvent.mouseDown(screen.getByLabelText('City'));
    fireEvent.click(screen.getByRole('option', { name: 'Pune' }));
    expect(onValues).toHaveBeenLastCalledWith(['Pune', '', '5']);
    type('Area (optional)', 'Baner');
    expect(onValues).toHaveBeenLastCalledWith(['Pune', 'Baner', '5']);
    fireEvent.click(screen.getByTitle('Clear'));
    expect(onValues).toHaveBeenLastCalledWith(['', 'Baner', '5']);
  });

  it('keeps the distance’s place when the city is picked before anything else', () => {
    show({ key: 'near', kind: 'NEAR', options: [{ value: 'Pune', label: 'Pune' }] }, 'near');
    fireEvent.mouseDown(screen.getByLabelText('City'));
    fireEvent.click(screen.getByRole('option', { name: 'Pune' }));
    expect(onValues).toHaveBeenLastCalledWith(['Pune', '', '']);
  });

  it('keeps the distance’s place when the area is typed before anything else', () => {
    show({ key: 'near', kind: 'NEAR' }, 'near', { error: 'Pick a city and a distance from 0.5 to 50 km' });
    type('Area (optional)', 'Baner');
    expect(onValues).toHaveBeenLastCalledWith(['', 'Baner', '']);
    expect(screen.getByText('Pick a city and a distance from 0.5 to 50 km')).toBeInTheDocument();
  });
});

describe('one value', () => {
  it.each([
    ['contains', 'Value', 'text'],
    ['not_contains', 'Value', 'text'],
    ['gte', 'Number', 'number'],
    ['lte', 'Number', 'number'],
    ['last_days', 'Days', 'number'],
    ['not_last_days', 'Days', 'number'],
    ['next_days', 'Days', 'number'],
  ])('%s asks for it as “%s”', (op, label, inputType) => {
    show({ kind: 'TEXT' }, op, { error: 'Not yet' });
    const input = screen.getByLabelText(label);
    expect(input).toHaveAttribute('type', inputType);
    fireEvent.change(input, { target: { value: '7' } });
    expect(onValue).toHaveBeenLastCalledWith('7');
    expect(screen.getByText('Not yet')).toBeInTheDocument();
  });
});

describe('nothing', () => {
  it.each(['is_true', 'is_false', 'set', 'not_set', 'ever', 'never', 'today', 'overdue'])('%s says it by itself', (op) => {
    const { container } = show({ kind: 'BOOLEAN' }, op);
    expect(container.querySelector('input')).toBeNull();
  });
});
