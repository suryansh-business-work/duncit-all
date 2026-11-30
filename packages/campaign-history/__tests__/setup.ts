import { afterEach, expect } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { cleanup, configure } from '@testing-library/react';

expect.extend(matchers);

// findBy*/waitFor give up after 1 s by default; under v8 coverage on CI's two-core runner the
// first render of the whole history takes longer than that.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
});
