import { describe, expect, it } from 'vitest';
import { portalsByRole, roleLabel, roleSummary, roleTitle } from '../src';

const CRM = { name: 'CRM', has_access: true, required_roles: ['CRM_MANAGER'] };
const HR = { name: 'HR', has_access: false, required_roles: ['HR_MANAGER'] };
const FINANCE = { name: 'Finance', has_access: true, required_roles: ['FINANCE_MANAGER', 'CRM_MANAGER'] };

describe('role words', () => {
  it('writes a role with spaces, or as a title', () => {
    expect(roleLabel('FINANCE_MANAGER')).toBe('FINANCE MANAGER');
    expect(roleTitle('FINANCE_MANAGER')).toBe('Finance Manager');
    expect(roleTitle('HOST')).toBe('Host');
  });

  it('sums the roles up in one line', () => {
    expect(roleSummary(undefined)).toBe('');
    expect(roleSummary([])).toBe('');
    expect(roleSummary(['CRM_MANAGER'])).toBe('CRM MANAGER');
    expect(roleSummary(['CRM_MANAGER', 'HOST', 'USER'])).toBe('CRM MANAGER +2');
  });
});

describe('portalsByRole', () => {
  it('lists under each role the consoles it opens, leaving out the ones refused', () => {
    expect(portalsByRole(['CRM_MANAGER', 'HR_MANAGER'], [CRM, HR, FINANCE])).toEqual([
      { role: 'CRM_MANAGER', portals: [CRM, FINANCE] },
      { role: 'HR_MANAGER', portals: [] },
    ]);
  });

  it('gives SUPER_ADMIN every console the account can open', () => {
    expect(portalsByRole(['SUPER_ADMIN'], [CRM, HR, FINANCE])).toEqual([
      { role: 'SUPER_ADMIN', portals: [CRM, FINANCE] },
    ]);
  });
});
