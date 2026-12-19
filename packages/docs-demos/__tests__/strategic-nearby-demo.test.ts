import { describe, expect, it } from 'vitest';
import utils from '../src/demos/utils';

/** The Strategic Nearby Mapping demos the Tech portal's Package Documentation runs. */

const demo = (id: string) => {
  const found = utils.demos.find((d) => d.id === id);
  if (!found?.compute) throw new Error(`no computed demo ${id}`);
  return { mock: found.mock as Record<string, unknown>, compute: found.compute };
};

describe('strategic nearby demos', () => {
  it('centre hides a private address and drops a count of none', () => {
    const { mock, compute } = demo('nearby-centre');
    expect(compute(mock)).toEqual({ Address: '4 Link Road, Andheri West, Mumbai', Source: 'Past event venue, 3 pods' });
    expect(compute({ ...mock, address: '', uses: 0 })).toEqual({ Address: 'Private address, Mumbai', Source: 'Past event venue' });
  });

  it('count adds every type up', () => {
    const { mock, compute } = demo('nearby-count');
    expect(compute(mock)).toEqual({ Summary: '12 within 5 km. Hosts 3, venues 6, creators 1, communities 2' });
  });

  it('CRM status says who is on a lead, and that a partner may not be one', () => {
    const { mock, compute } = demo('nearby-crm-status');
    expect(compute(mock)).toEqual({ Status: { label: 'Contacted', tone: 'WARNING' }, Owner: 'Being worked on: Asha' });
    expect(compute({ crm_status: '', crm_tone: '', in_progress: false, assigned_to: '' })).toEqual({ Status: { label: 'Not in CRM', tone: 'NEUTRAL' }, Owner: 'nobody' });
  });

  it('PDF refuses a big file and says when a distance is not known', () => {
    const { mock, compute } = demo('nearby-pdf');
    expect(compute(mock)).toEqual({ File: 'can be read', Person: '1.4 km, inside the radius' });
    const big = { file: { name: 'leads.pdf', type: 'application/pdf', size: 6 * 1024 * 1024 }, person: { distance_km: null, inside_radius: false, in_list: false } };
    expect(compute(big)).toEqual({ File: 'Choose a file under 5 MB.', Person: 'Distance not known' });
  });
});
