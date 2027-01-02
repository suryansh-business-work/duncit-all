import { describe, expect, it, vi } from 'vitest';
import {
  GIG_FORM_STEPS,
  gigCategoryIconKey,
  gigCategoryShortTitle,
  gigFormNextKey,
  gigFormStepFields,
  gigFormStepKeys,
  gigFormStepMoves,
  gigFormStepOf,
  gigJobFormOptions,
  emptyGigJobValues,
  gigRolesText,
} from '../src';

describe('gigCategoryIconKey', () => {
  it.each([
    ['Photography & Videography', 'photo'],
    ['Food & Catering', 'food'],
    ['Decoration', 'decor'],
    ['Entertainment', 'music'],
    ['Event Staff', 'staff'],
    ['Marketing & Promotion', 'promo'],
    ['Audio & Technical', 'tech'],
    ['Logistics & Operations', 'logistics'],
    ['Workshop Experts', 'workshop'],
    ['Party & Social', 'party'],
    ['Sports & Gaming', 'sports'],
    ['Sponsorship', 'other'],
  ])('reads %s as %s', (title, key) => {
    expect(gigCategoryIconKey(title)).toBe(key);
  });
});

describe('gigCategoryShortTitle', () => {
  it('keeps what comes before the first "&" or comma', () => {
    expect(gigCategoryShortTitle('Photography & Videography')).toBe('Photography');
    expect(gigCategoryShortTitle('Chairs, Tents & Tables')).toBe('Chairs');
    expect(gigCategoryShortTitle('Sponsorship')).toBe('Sponsorship');
  });
});

describe('gigRolesText', () => {
  it('lists up to three roles and counts the rest', () => {
    expect(gigRolesText([])).toBe('');
    expect(gigRolesText(['DJ', 'Chef', 'Host'])).toBe('DJ · Chef · Host');
    expect(gigRolesText(['DJ', 'Chef', 'Host', 'Editor', 'Usher'])).toBe('DJ · Chef · Host +2');
  });
});

describe('the three-step post form', () => {
  it('validates each step’s own fields, and none past the end', () => {
    expect(gigFormStepFields(0)).toContain('category_id');
    expect(gigFormStepFields(1)).toContain('location_id');
    expect(gigFormStepFields(2)).toEqual(['contact_name', 'contact_phone', 'contact_email']);
    expect(gigFormStepFields(GIG_FORM_STEPS.length)).toEqual([]);
  });

  it('finds the first step holding a refused field, falling back to the first', () => {
    expect(gigFormStepOf(['contact_phone', 'budget'])).toBe(1);
    expect(gigFormStepOf(['contact_email'])).toBe(2);
    expect(gigFormStepOf(['unknown'])).toBe(0);
  });

  it('moves forward only once this step’s fields pass', async () => {
    const setStep = vi.fn();
    const validate = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await gigFormStepMoves(1, setStep, validate).next();
    expect(setStep).not.toHaveBeenCalled();
    await gigFormStepMoves(1, setStep, validate).next();
    expect(validate).toHaveBeenLastCalledWith([...GIG_FORM_STEPS[1]]);
    expect(setStep).toHaveBeenCalledWith(2);
  });

  it('goes back to the step holding a field refused at submit', () => {
    const setStep = vi.fn();
    gigFormStepMoves(2, setStep, vi.fn()).showRefused({ budget: { message: 'no' } });
    expect(setStep).toHaveBeenCalledWith(1);
  });

  it('sets the form up on the given values and resolver, checking a field as it is left', () => {
    const values = emptyGigJobValues(null);
    const resolver = vi.fn();
    expect(gigJobFormOptions(values, resolver)).toEqual({ defaultValues: values, resolver, mode: 'onBlur' });
  });

  it('names the steps and the way forward, which the last step does not have', () => {
    expect(gigFormStepKeys()).toHaveLength(GIG_FORM_STEPS.length);
    expect(gigFormNextKey(0)).toBe('gigJobs.form.nextWhen');
    expect(gigFormNextKey(1)).toBe('gigJobs.form.nextContact');
    expect(gigFormNextKey(2)).toBeNull();
  });
});
