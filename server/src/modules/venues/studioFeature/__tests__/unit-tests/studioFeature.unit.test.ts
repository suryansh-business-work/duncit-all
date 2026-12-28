import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GraphQLContext } from '@context';
import { STUDIO_OPTION_ROWS } from '@modules/platform/settings/studioOptionFlags';
import { studioFeatureResolvers } from '../../studioFeature.resolver';
import { OPTIONAL_VENUE_OPTIONS } from '../../studioFeature.service';

/** The Studio catalogue every surface renders (@duncit/utils), read as text (rule 40). */
const CATALOGUE = readFileSync(resolve(__dirname, '../../../../../../../packages/utils/src/studio-catalogue.ts'), 'utf8');

describe('OPTIONAL_VENUE_OPTIONS', () => {
  it('is exactly the options the shared catalogue marks optional', () => {
    const optional = CATALOGUE.split('\n').flatMap((line) => (line.includes('optional: true }') ? [/key: '([a-z-]+)'/.exec(line)?.[1]] : []));
    expect(optional).toHaveLength(OPTIONAL_VENUE_OPTIONS.size);
    expect(new Set(optional)).toEqual(OPTIONAL_VENUE_OPTIONS);
  });

  it('names only options the Venue Studio has', () => {
    const keys = new Set(STUDIO_OPTION_ROWS.VENUE.map(([key]) => key));
    expect([...OPTIONAL_VENUE_OPTIONS].filter((key) => !keys.has(key))).toEqual([]);
  });
});

describe('who may use it', () => {
  const as = (user: unknown) => ({ user }) as GraphQLContext;
  const { Query, Mutation } = studioFeatureResolvers;
  const args = { option_key: 'food-menu', shown: false };

  it('asks a visitor to sign in', () => {
    expect(() => Query.myHiddenVenueOptions({}, {}, as(null))).toThrow('Not authenticated');
    expect(() => Mutation.setMyVenueOption({}, args, as(null))).toThrow('Not authenticated');
  });

  it('refuses somebody who runs no venue', () => {
    const host = as({ id: 'u1', roles: ['HOST'] });
    expect(() => Query.myHiddenVenueOptions({}, {}, host)).toThrow('Access Denied');
    expect(() => Mutation.setMyVenueOption({}, args, host)).toThrow('Access Denied');
  });
});
