import { describe, expect, it } from 'vitest';
import { kindMetaByKind, kindMetaBySlug, surveyKinds } from './surveyKinds';
import { initialKind } from './SurveyBuilderPage/helpers';

const t = (key: string) => `t:${key}`;

describe('surveyKinds', () => {
  it('orders the hub cards with freelancer as the fifth audience', () => {
    expect(surveyKinds(t).map((m) => m.kind)).toEqual(['VENUE', 'HOST', 'ECOMM', 'CLUB_ADMIN', 'FREELANCER']);
  });

  it('routes the freelancer cards by the freelancer slug with their own copy', () => {
    const meta = kindMetaBySlug('freelancer', t);
    expect(meta?.kind).toBe('FREELANCER');
    expect(meta?.label).toBe('t:onboarding.common.freelancer');
    expect(meta?.title).toBe('t:onboarding.surveys.freelancerSurveys');
    expect(meta?.subtitle).toBe('t:onboarding.surveys.questionsForFreelancerOnboarding');
    expect(kindMetaByKind('FREELANCER', t).slug).toBe('freelancer');
  });

  it('resolves no meta for an unknown or missing slug', () => {
    expect(kindMetaBySlug('pet-sitter', t)).toBeUndefined();
    expect(kindMetaBySlug(undefined, t)).toBeUndefined();
  });
});

describe('initialKind', () => {
  it('keeps a known ?kind, freelancer included', () => {
    expect(initialKind('FREELANCER')).toBe('FREELANCER');
    expect(initialKind('CLUB_ADMIN')).toBe('CLUB_ADMIN');
  });

  it('falls back to venue for an unknown or absent ?kind', () => {
    expect(initialKind('SELLER')).toBe('VENUE');
    expect(initialKind(null)).toBe('VENUE');
  });
});
