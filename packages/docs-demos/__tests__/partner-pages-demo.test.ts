import { describe, expect, it } from 'vitest';
import { isValidElement } from 'react';
import type { PackageDemo } from '../src/types';
import brandStudio from '../src/demos/brand-studio';
import venueRegistration from '../src/demos/venue-registration';
import { loadPackageDemos, loadPackageDemoSource } from '../src/registry';

/** The demos of the two packages the Partner app and mWeb share. */
const run = (demo: PackageDemo, change: Record<string, unknown> = {}) => demo.compute?.({ ...(demo.mock as object), ...change });

describe('venue-registration demo', () => {
  const demo = venueRegistration.demos[0];

  it('names the sections a half-filled application still lacks, and never asks for the spaces', () => {
    const result = run(demo);
    expect(result?.['Can be submitted']).toBe(false);
    expect(result?.['Sections that are not complete']).toContain('owner');
    expect(JSON.stringify(result?.Errors)).not.toContain('capacity_items');
    expect(result?.['What the first save sends']).toMatchObject({ venue_name: 'Court Yard Badminton' });
  });

  it('refuses a name that is too short', () => {
    expect(JSON.stringify(run(demo, { venue_name: 'A' })?.Errors)).toContain('venue_name');
  });
});

describe('the docs registry', () => {
  it.each([
    ['venue-registration', venueRegistration],
    ['brand-studio', brandStudio],
  ])('opens the %s demo and its source', async (slug, module) => {
    expect(await loadPackageDemos(slug)).toBe(module);
    expect(await loadPackageDemoSource(slug)).toContain(`defineDemos('${slug}'`);
  });
});

describe('brand-studio demo', () => {
  const demo = brandStudio.demos[0];

  it('reads a switched-off listing as paused, and a denied one as past pausing', () => {
    expect(run(demo)).toEqual({ 'Where it stands': 'APPROVED', 'Can be paused or resumed': true });
    expect(run(demo, { is_active: false })).toEqual({ 'Where it stands': 'PAUSED', 'Can be paused or resumed': true });
    expect(run(demo, { listing_review_status: 'DENIED' })).toEqual({ 'Where it stands': 'DENIED', 'Can be paused or resumed': false });
  });

  it('draws the listing', () => {
    expect(isValidElement(demo.render?.(demo.mock))).toBe(true);
  });
});
