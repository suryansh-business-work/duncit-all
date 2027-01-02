/** The yearly dark-pattern self-audit form both the Legal and ecomm portals publish from. */
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DarkPatternAuditForm, type DarkPatternAudit, type DarkPatternAuditKeys } from '../src/dark-pattern-audit';

const KEYS: DarkPatternAuditKeys = {
  hint: 'hint',
  current: 'current',
  expired: 'expired',
  auditedOn: 'auditedOn',
  certifiedBy: 'certifiedBy',
  certifiedByHint: 'certifiedByHint',
  save: 'save',
  neededDate: 'neededDate',
  future: 'future',
  neededName: 'neededName',
};

const show = (saved: DarkPatternAudit, saving = false) => {
  const onSubmit = vi.fn(async () => undefined);
  render(
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <DarkPatternAuditForm t={(key) => key} keys={KEYS} saved={saved} saving={saving} onSubmit={onSubmit} />
    </LocalizationProvider>,
  );
  return onSubmit;
};

const publish = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
  });
};

describe('DarkPatternAuditForm', () => {
  it('sends the saved day and the trimmed signatory', async () => {
    const onSubmit = show({ audited_on: '2026-03-05', certified_by: 'Asha Rao', current: true });
    expect(screen.getByText('current')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: /certifiedBy/ }), { target: { value: '  Ravi Sen  ' } });
    await publish();
    expect(onSubmit).toHaveBeenCalledWith({ audited_on: '2026-03-05', certified_by: 'Ravi Sen' });
  });

  it('warns that a lapsed certificate is no longer current', () => {
    show({ audited_on: '2020-01-01', certified_by: 'Asha Rao', current: false });
    expect(screen.getByText('expired')).toBeInTheDocument();
    expect(screen.queryByText('current')).not.toBeInTheDocument();
  });

  it('refuses a blank day and a blank name, and shows no certificate status when never audited', async () => {
    const onSubmit = show({ audited_on: '', certified_by: '', current: false });
    expect(screen.queryByText('expired')).not.toBeInTheDocument();
    await publish();
    expect(screen.getByText('neededDate')).toBeInTheDocument();
    expect(screen.getByText('neededName')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a day that has not happened yet', async () => {
    const onSubmit = show({ audited_on: '2999-01-01', certified_by: 'Asha Rao', current: false });
    await publish();
    expect(screen.getByText('future')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('holds the button while saving', () => {
    show({ audited_on: '2026-03-05', certified_by: 'Asha Rao', current: true }, true);
    expect(screen.getByRole('button', { name: /save/ })).toBeDisabled();
  });
});
