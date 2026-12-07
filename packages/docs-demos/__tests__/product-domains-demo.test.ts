import { afterEach, describe, expect, it } from 'vitest';
import { setProductDomains } from '@duncit/utils';
import { productDomainsDemos } from '../src/demos/utils/product-domains';

/** The product-domains demo the Tech portal's Package Documentation runs: what it shows for its mock and for edited ones. */

const [demo] = productDomainsDemos;
type Mock = typeof demo.mock;
const run = (mock: Mock) => (demo.compute as (m: Mock) => Record<string, unknown>)(mock);

afterEach(() => setProductDomains(null));

describe('product-domains demo', () => {
  it('shows the Tech portal value winning over the staging fallback', () => {
    expect(run(demo.mock)).toEqual({ fallback: 'https://staging.mweb.duncit.com', mwebUrl: 'https://m.duncit.com' });
  });

  it('falls back to production, or localhost in development, when nothing was loaded', () => {
    const production = { loaded: '', graphqlUrl: 'https://server.duncit.com/graphql', isDevelopment: false };
    expect(run(production)).toEqual({ fallback: 'https://mweb.duncit.com', mwebUrl: 'https://mweb.duncit.com' });
    expect(run({ ...production, isDevelopment: true }).mwebUrl).toBe('http://localhost:2003');
  });
});
