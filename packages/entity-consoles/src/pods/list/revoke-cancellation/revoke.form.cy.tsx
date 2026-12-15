import { describe, expect, it } from 'vitest';
import { ADMIN_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/app-settings';
import { buildRevokeSchema, slotLabel } from './revoke.form';

// The real English copy, so a renamed key fails here instead of passing as a bare key.
const t = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(ADMIN_BUNDLE) }).t;

const errorsOf = (requiresReplacement: boolean, venue_slot_id: string): string[] => {
  const result = buildRevokeSchema(requiresReplacement, t).safeParse({ venue_slot_id });
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe('buildRevokeSchema', () => {
  it('asks for a replacement slot when the pod’s own slot is gone', () => {
    expect(errorsOf(true, '')).toEqual(['Pick a replacement slot']);
    expect(errorsOf(true, '   ')).toEqual(['Pick a replacement slot']);
  });

  it('accepts a picked replacement slot', () => {
    expect(errorsOf(true, 'slot-1')).toEqual([]);
  });

  it('needs no slot when the pod’s own slot comes back', () => {
    expect(errorsOf(false, '')).toEqual([]);
  });
});

describe('slotLabel', () => {
  const slot = { id: 's1', start_at: '2099-01-01T08:30:00.000Z', end_at: '2099-01-01T11:30:00.000Z', price: 0, space_label: 'Lawn' };

  it('names the window, the space and the venue price', () => {
    const label = slotLabel(slot, '₹');
    expect(label).toContain('Lawn');
    expect(label.endsWith('₹0.00')).toBe(true);
    expect(label).toContain(' – ');
  });

  it('leaves out a space the venue never named', () => {
    const label = slotLabel({ ...slot, space_label: '' }, '₹');
    expect(label).not.toContain('Lawn');
    expect(label).not.toMatch(/·\s*·/);
  });
});
