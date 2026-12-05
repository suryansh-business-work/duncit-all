/**
 * A built-in status list that names a status with no stage meaning must fail
 * loudly at the first read, never seed a stage with no colour, chance or half.
 */
jest.mock('@modules/crm/crm/crm.constants', () => ({
  VENUE_LEAD_STATUSES: ['New', 'Paused', 'Won'],
  HOST_LEAD_STATUSES: ['New', 'Won'],
}));

import { defaultStages } from '../../leadStage.defaults';

describe('defaultStages with a status it has no meaning for', () => {
  it('names the status instead of seeding a broken stage', () => {
    expect(() => defaultStages('VENUE_LEAD')).toThrow('No built-in stage named Paused');
  });

  it('still seeds the types whose statuses it knows', () => {
    expect(defaultStages('HOST_LEAD').map((s) => s.name)).toEqual(['New', 'Won']);
  });
});
