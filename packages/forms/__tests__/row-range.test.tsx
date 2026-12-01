import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { SelectRowsDialog, type RowRangeTranslate } from '../src';
import { makeRowRangeSchema, rowRangeDefaults, toRowRange } from '../src/schemas';

/** Copy resolves as its key, so the assertions name WHICH line is drawn. */
const t: RowRangeTranslate = (key) => key;
type Parsed = { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } };
const issues = (result: Parsed) => (result.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`);

describe('row range schema', () => {
  const schema = makeRowRangeSchema(t, 100);

  it('takes whole rows inside the view, a single row included', () => {
    expect(toRowRange(schema.parse({ from: ' 1 ', to: '100' }))).toEqual({ from: 1, to: 100 });
    expect(schema.safeParse({ from: '7', to: '7' }).success).toBe(true);
  });

  it('refuses blanks, fractions, zero, rows past the end and a backwards range', () => {
    expect(issues(schema.safeParse(rowRangeDefaults))).toEqual(['from: shell.rowRange.whole', 'to: shell.rowRange.whole']);
    expect(issues(schema.safeParse({ from: '0', to: '1.5' }))).toEqual(['from: shell.rowRange.whole', 'to: shell.rowRange.whole']);
    expect(issues(schema.safeParse({ from: '101', to: '101' }))).toEqual(['from: shell.rowRange.past', 'to: shell.rowRange.past']);
    expect(issues(schema.safeParse({ from: '9', to: '3' }))).toEqual(['to: shell.rowRange.order']);
  });
});

const open = () => {
  const onClose = vi.fn();
  const onSelect = vi.fn();
  render(<SelectRowsDialog open total={40} t={t} onClose={onClose} onSelect={onSelect} />);
  const type = (name: 'from' | 'to', value: string) => fireEvent.change(screen.getByTestId(`row-range-${name}`), { target: { value } });
  return { onClose, onSelect, type, apply: () => fireEvent.click(screen.getByRole('button', { name: 'shell.rowRange.apply' })) };
};

describe('SelectRowsDialog', () => {
  it('hands over the two rows as numbers and closes', async () => {
    const { onClose, onSelect, type, apply } = open();
    type('from', ' 11 ');
    type('to', '40');
    apply();
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith({ from: 11, to: 40 }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open and says why when a row is past the end', async () => {
    const { onClose, onSelect, type, apply } = open();
    type('from', '1');
    type('to', '41');
    apply();
    expect(await screen.findByText('shell.rowRange.past')).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel without picking', () => {
    const { onClose, onSelect } = open();
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
