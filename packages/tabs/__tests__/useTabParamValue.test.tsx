import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useTabParamValue } from '../src/useTabParamValue';

function Probe({ param }: Readonly<{ param?: string }>) {
  const tab = useTabParamValue(param);
  const { search, key } = useLocation();
  const navigate = useNavigate();
  return (
    <div>
      <output data-testid="value">{tab.value ?? 'none'}</output>
      <output data-testid="search">{search}</output>
      <output data-testid="key">{key}</output>
      <button type="button" onClick={() => tab.onChange('bills')}>
        go bills
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        back
      </button>
    </div>
  );
}

const renderAt = (entries: string[], param?: string) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Probe param={param} />
    </MemoryRouter>,
  );

const text = (id: string) => screen.getByTestId(id).textContent;

describe('useTabParamValue', () => {
  it('reads null when the URL names no tab, and the raw value when it does', () => {
    renderAt(['/venues/smart/pos']);
    expect(text('value')).toBe('none');
  });

  it('passes an unknown value through untouched for the tool to resolve', () => {
    renderAt(['/venues/smart/pos?selectedtab=gone']);
    expect(text('value')).toBe('gone');
  });

  it('writes the tab to ?selectedtab= and keeps the other params', async () => {
    renderAt(['/venues/smart/pos?venue=v1']);
    await userEvent.click(screen.getByRole('button', { name: 'go bills' }));
    expect(text('value')).toBe('bills');
    expect(text('search')).toBe('?venue=v1&selectedtab=bills');
  });

  it('replaces the history entry, so Back leaves the page instead of the tab', async () => {
    renderAt(['/venues', '/venues/smart/pos']);
    await userEvent.click(screen.getByRole('button', { name: 'go bills' }));
    await userEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(text('search')).toBe('');
    expect(text('value')).toBe('none');
  });

  it('uses its own key for a second strip on the same route', async () => {
    renderAt(['/venues/smart/pos?selectedtab=menu'], 'selectedtab_bills');
    expect(text('value')).toBe('none');
    await userEvent.click(screen.getByRole('button', { name: 'go bills' }));
    expect(text('search')).toBe('?selectedtab=menu&selectedtab_bills=bills');
  });
});
