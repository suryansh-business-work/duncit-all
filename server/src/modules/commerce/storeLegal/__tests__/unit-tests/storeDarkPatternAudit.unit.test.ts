import { cleanDarkPatternAudit, darkPatternAuditOut } from '../../storeDarkPatternAudit';

/** The yearly dark-pattern self-audit: what may be recorded, and how long its certificate shows. */
const NOW = new Date('2027-01-02T06:00:00.000Z');

describe('cleanDarkPatternAudit', () => {
  it('keeps the day and the signer, trimmed', () => {
    expect(cleanDarkPatternAudit({ audited_on: ' 2027-01-02 ', certified_by: ' Asha Rao, Director ' }, NOW)).toEqual({
      audited_on: '2027-01-02',
      certified_by: 'Asha Rao, Director',
    });
  });

  it.each([
    [{ audited_on: '', certified_by: 'A' }, 'Audit date is required'],
    [{ audited_on: '2026-02-30', certified_by: 'A' }, 'Enter a valid audit date'],
    [{ audited_on: 'last week', certified_by: 'A' }, 'Enter a valid audit date'],
    [{ audited_on: '2027-01-03', certified_by: 'A' }, 'The audit date cannot be in the future'],
    [{ audited_on: '2027-01-01', certified_by: '  ' }, 'Certified by is required'],
    [{ audited_on: '2027-01-01', certified_by: 'x'.repeat(121) }, 'Certified by is too long'],
  ])('refuses %j', (input, message) => {
    expect(() => cleanDarkPatternAudit(input, NOW)).toThrow(message);
  });

  it('uses today when no clock is given', () => {
    expect(cleanDarkPatternAudit({ audited_on: '2020-01-01', certified_by: 'A' }).audited_on).toBe('2020-01-01');
  });
});

describe('darkPatternAuditOut', () => {
  const current = (audited_on: string, certified_by = 'A') => darkPatternAuditOut({ audited_on, certified_by }, NOW).current;

  it('shows the certificate for a year from the day of the audit', () => {
    expect([current('2027-01-02'), current('2026-01-03')]).toEqual([true, true]);
    expect([current('2026-01-02'), current('2027-01-03'), current(''), current('broken'), current('2027-01-01', '')]).toEqual([false, false, false, false, false]);
  });

  it('reads a store that never recorded one as blank', () => {
    expect(darkPatternAuditOut(undefined)).toEqual({ audited_on: '', certified_by: '', current: false });
  });
});
