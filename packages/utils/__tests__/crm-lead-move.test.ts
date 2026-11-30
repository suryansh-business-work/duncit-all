import { describe, expect, it } from 'vitest';
import { CRM_MOVE_LEAD_TYPE_KEY, CRM_MOVE_OUTCOME_KEY, CRM_MOVE_OUTCOME_TONE, crmMoveRowDetail } from '../src';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}(${Object.values(options.vars).join('|')})` : key;

describe('CRM Move leads labels', () => {
  it('names all five lead types', () => {
    expect(Object.keys(CRM_MOVE_LEAD_TYPE_KEY)).toEqual(['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD']);
    expect(CRM_MOVE_LEAD_TYPE_KEY.HOST_LEAD).toBe('crm.moveLeads.typeHost');
  });

  it('words and colours every outcome the API returns', () => {
    expect(Object.keys(CRM_MOVE_OUTCOME_KEY)).toEqual(['MOVED', 'SKIPPED', 'FAILED']);
    expect(CRM_MOVE_OUTCOME_TONE).toEqual({ MOVED: 'success', SKIPPED: 'info', FAILED: 'error' });
  });
});

describe('crmMoveRowDetail', () => {
  it('says why a lead was skipped or failed, before anything else', () => {
    expect(crmMoveRowDetail({ reason: 'A venue lead needs a city.', carried_fields: ['Amenities'] }, t)).toBe('A venue lead needs a city.');
  });

  it('lists the fields kept in a moved lead’s notes', () => {
    expect(crmMoveRowDetail({ reason: '', carried_fields: ['Capacity min', 'Amenities'] }, t)).toBe('crm.moveLeads.keptInNotes(Capacity min, Amenities)');
  });

  it('says nothing when a lead moved whole', () => {
    expect(crmMoveRowDetail({ reason: '', carried_fields: [] }, t)).toBe('');
  });
});
